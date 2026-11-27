/**
 * Un token de IA por usuario, sin base de datos. Solo para servidor.
 * En disco (OPENCUT_DATA_DIR) se guarda el hash, nunca el token.
 */
import { createHash, randomBytes } from "node:crypto";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { hasUser } from "@/auth/access";

type Env = Record<string, string | undefined>;
type Entry = { hash: string; createdAt: string };

export const TOKEN_PATTERN = /^ocai_[A-Za-z0-9_-]{43}$/;

function folder(env: Env) {
	return env.OPENCUT_DATA_DIR || join(process.cwd(), ".opencut-data");
}

function digest(token: string) {
	return createHash("sha256").update(token).digest("hex");
}

async function load(env: Env): Promise<Map<string, Entry>> {
	try {
		const raw = await readFile(join(folder(env), "ai-tokens.json"), "utf8");
		return new Map(Object.entries(JSON.parse(raw) as Record<string, Entry>));
	} catch (error) {
		if ((error as NodeJS.ErrnoException).code === "ENOENT") return new Map();
		throw error;
	}
}

// Los cambios van en fila para que dos pedidos simultáneos no se pisen.
let queue: Promise<unknown> = Promise.resolve();

function change(env: Env, edit: (entries: Map<string, Entry>) => void) {
	const next = queue.then(async () => {
		const entries = await load(env);
		edit(entries);
		await mkdir(folder(env), { recursive: true });
		const file = join(folder(env), "ai-tokens.json");
		await writeFile(
			`${file}.tmp`,
			JSON.stringify(Object.fromEntries(entries)),
			{ mode: 0o600 },
		);
		await rename(`${file}.tmp`, file);
	});
	queue = next.catch(() => {});
	return next;
}

/** Crea el token del usuario y anula el anterior. Solo se devuelve esta vez. */
export async function createAiToken({
	username,
	env = process.env,
}: {
	username: string;
	env?: Env;
}): Promise<string> {
	const token = `ocai_${randomBytes(32).toString("base64url")}`;
	await change(env, (entries) => {
		entries.set(username, {
			hash: digest(token),
			createdAt: new Date().toISOString(),
		});
	});
	return token;
}

export async function revokeAiToken({
	username,
	env = process.env,
}: {
	username: string;
	env?: Env;
}): Promise<void> {
	await change(env, (entries) => {
		entries.delete(username);
	});
}

export async function getAiTokenDate({
	username,
	env = process.env,
}: {
	username: string;
	env?: Env;
}): Promise<string | null> {
	return (await load(env)).get(username)?.createdAt ?? null;
}

/** Devuelve el dueño del token, si sigue vigente y el usuario sigue autorizado. */
export async function findAiTokenOwner({
	token,
	env = process.env,
}: {
	token: string;
	env?: Env;
}): Promise<string | null> {
	if (!TOKEN_PATTERN.test(token)) return null;
	const hash = digest(token);
	for (const [username, entry] of await load(env)) {
		if (entry.hash === hash) {
			return hasUser({ username, env }) ? username : null;
		}
	}
	return null;
}
