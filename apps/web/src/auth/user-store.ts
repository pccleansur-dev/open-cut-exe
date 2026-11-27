/**
 * Usuarios sin base de datos. Solo para servidor.
 * - Los administradores salen siempre de OPENCUT_AUTH_USERS (la llave de rescate).
 * - El resto vive en `users.json` (OPENCUT_DATA_DIR). Mientras ese archivo no exista valen los
 *   de la variable; el primer guardado los copia y a partir de ahí manda el archivo.
 */
import { randomBytes, scrypt } from "node:crypto";
import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";

export type Env = Record<string, string | undefined>;
export type User = {
	salt: string;
	hash: string;
	disabled?: boolean;
	createdAt?: string;
};

export const USERNAME = /^[a-z0-9._@-]{1,64}$/;
export const MIN_PASSWORD = 10;
const MAX_USERS = 200;
const ENTRY = /^([a-z0-9._@-]{1,64}):([0-9a-f]{32}):([0-9a-f]{128})$/;

export class UserError extends Error {
	constructor(
		message: string,
		readonly status = 400,
	) {
		super(message);
	}
}

export function dataDir(env: Env = process.env): string {
	return env.OPENCUT_DATA_DIR || join(process.cwd(), ".opencut-data");
}

export function derivePassword({
	password,
	salt,
}: {
	password: string;
	salt: string;
}) {
	return new Promise<Buffer>((resolve, reject) => {
		scrypt(password, Buffer.from(salt, "hex"), 64, (error, key) =>
			error ? reject(error) : resolve(key),
		);
	});
}

function envUsers(env: Env) {
	const users = new Map<string, User>();
	for (const raw of (env.OPENCUT_AUTH_USERS ?? "").split(",")) {
		const match = ENTRY.exec(raw.trim());
		if (match) users.set(match[1], { salt: match[2], hash: match[3] });
	}
	return users;
}

function adminNames(env: Env) {
	return new Set(
		(env.OPENCUT_ADMIN_USERS || "admin")
			.split(",")
			.map((name) => name.trim().toLowerCase())
			.filter(Boolean),
	);
}

export function isAdmin({
	username,
	env = process.env,
}: {
	username: string;
	env?: Env;
}): boolean {
	return adminNames(env).has(username) && envUsers(env).has(username);
}

/** `null`: todavía no hay archivo. `"broken"`: existe pero no se puede leer. */
function readStored(env: Env): Map<string, User> | null | "broken" {
	try {
		const raw = readFileSync(join(dataDir(env), "users.json"), "utf8");
		return new Map(Object.entries(JSON.parse(raw) as Record<string, User>));
	} catch (error) {
		if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
		console.error("No se pudo leer users.json", error);
		return "broken";
	}
}

/** Usuarios administrables: los del archivo, o los de la variable si aún no hay archivo. */
function managedUsers(env: Env, stored = readStored(env)) {
	const source =
		stored === "broken" ? new Map<string, User>() : (stored ?? envUsers(env));
	const admins = adminNames(env);
	return new Map(Array.from(source).filter(([name]) => !admins.has(name)));
}

/** Quienes pueden entrar ahora mismo (los suspendidos quedan fuera). */
export function loadActiveUsers(env: Env = process.env): Map<string, User> {
	const users = new Map(
		Array.from(managedUsers(env)).filter(([, user]) => !user.disabled),
	);
	const admins = adminNames(env);
	for (const [name, user] of envUsers(env)) {
		if (admins.has(name)) users.set(name, user);
	}
	return users;
}

// Lectura y escritura síncronas y sin esperas en medio: dos pedidos no se pisan.
function change(env: Env, edit: (users: Map<string, User>) => void) {
	const stored = readStored(env);
	if (stored === "broken") {
		throw new UserError("El archivo de usuarios está dañado", 500);
	}
	const users = managedUsers(env, stored);
	edit(users);
	mkdirSync(dataDir(env), { recursive: true });
	const file = join(dataDir(env), "users.json");
	writeFileSync(`${file}.tmp`, JSON.stringify(Object.fromEntries(users)), {
		mode: 0o600,
	});
	renameSync(`${file}.tmp`, file);
}

export function listUsers(env: Env = process.env) {
	// Al abrir el panel por primera vez, los usuarios de la variable pasan al archivo.
	if (readStored(env) === null) change(env, () => {});
	const admins = Array.from(envUsers(env).keys())
		.filter((username) => adminNames(env).has(username))
		.map((username) => ({
			username,
			isAdmin: true,
			disabled: false,
			createdAt: null as string | null,
		}));
	const others = Array.from(managedUsers(env), ([username, user]) => ({
		username,
		isAdmin: false,
		disabled: Boolean(user.disabled),
		createdAt: user.createdAt ?? null,
	})).sort((a, b) => a.username.localeCompare(b.username));
	return [...admins, ...others];
}

async function protect(password: string) {
	if (password.length < MIN_PASSWORD || password.length > 256) {
		throw new UserError(
			`La contraseña debe tener al menos ${MIN_PASSWORD} caracteres`,
		);
	}
	const salt = randomBytes(16).toString("hex");
	const hash = (await derivePassword({ password, salt })).toString("hex");
	return { salt, hash };
}

export function generatePassword(): string {
	return randomBytes(12).toString("base64url");
}

function existing(users: Map<string, User>, username: string) {
	const user = users.get(username);
	if (!user) {
		throw new UserError("Ese usuario no existe o no se puede modificar", 404);
	}
	return user;
}

export async function createUser({
	username,
	password,
	env = process.env,
}: {
	username: string;
	password: string;
	env?: Env;
}): Promise<void> {
	if (!USERNAME.test(username)) {
		throw new UserError("Usá minúsculas, números y . _ @ -");
	}
	const secret = await protect(password);
	change(env, (users) => {
		if (users.has(username) || adminNames(env).has(username)) {
			throw new UserError("Ese usuario ya existe", 409);
		}
		if (users.size >= MAX_USERS) {
			throw new UserError("Se alcanzó el máximo de usuarios", 409);
		}
		users.set(username, { ...secret, createdAt: new Date().toISOString() });
	});
}

export async function setPassword({
	username,
	password,
	env = process.env,
}: {
	username: string;
	password: string;
	env?: Env;
}): Promise<void> {
	const secret = await protect(password);
	change(env, (users) => {
		users.set(username, { ...existing(users, username), ...secret });
	});
}

export function setDisabled({
	username,
	disabled,
	env = process.env,
}: {
	username: string;
	disabled: boolean;
	env?: Env;
}): void {
	change(env, (users) => {
		users.set(username, { ...existing(users, username), disabled });
	});
}

export function deleteUser({
	username,
	env = process.env,
}: {
	username: string;
	env?: Env;
}): void {
	change(env, (users) => {
		existing(users, username);
		users.delete(username);
	});
}
