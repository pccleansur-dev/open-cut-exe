/**
 * Acceso para usuarios autorizados, sin base de datos ni registro público.
 * Solo para servidor. Variables de entorno:
 * - OPENCUT_AUTH_USERS: `usuario:sal:hash` separados por comas (ver scripts/hash-password.mjs).
 * - OPENCUT_AUTH_SECRET: clave de al menos 32 caracteres para firmar la sesión.
 * - OPENCUT_AUTH_REQUIRED=1: exige login aunque falte configuración (así un error no abre la app).
 */
import { createHmac, scrypt, timingSafeEqual } from "node:crypto";

export const SESSION_COOKIE = "opencut_session";
export const SESSION_SECONDS = 60 * 60 * 24 * 14;

type User = { salt: string; hash: string };
type Env = Record<string, string | undefined>;

const ENTRY = /^([a-z0-9._@-]{1,64}):([0-9a-f]{32}):([0-9a-f]{128})$/;
const NO_USER: User = { salt: "0".repeat(32), hash: "0".repeat(128) };

function readConfig(env: Env) {
	const users = new Map<string, User>();
	for (const raw of (env.OPENCUT_AUTH_USERS ?? "").split(",")) {
		const match = ENTRY.exec(raw.trim());
		if (match) users.set(match[1], { salt: match[2], hash: match[3] });
	}
	const secret = env.OPENCUT_AUTH_SECRET ?? "";
	return { users, secret: secret.length >= 32 ? secret : null };
}

export function isAuthEnabled(env: Env = process.env): boolean {
	return (
		env.OPENCUT_AUTH_REQUIRED === "1" ||
		Boolean(env.OPENCUT_AUTH_USERS?.trim())
	);
}

export function hasUser({
	username,
	env = process.env,
}: {
	username: string;
	env?: Env;
}): boolean {
	return readConfig(env).users.has(username);
}

function derive({ password, salt }: { password: string; salt: string }) {
	return new Promise<Buffer>((resolve, reject) => {
		scrypt(password, Buffer.from(salt, "hex"), 64, (error, key) =>
			error ? reject(error) : resolve(key),
		);
	});
}

export async function verifyPassword({
	username,
	password,
	env = process.env,
}: {
	username: string;
	password: string;
	env?: Env;
}): Promise<boolean> {
	const user = readConfig(env).users.get(username);
	// Se calcula siempre, para no revelar por el tiempo de respuesta qué usuarios existen.
	const { salt, hash } = user ?? NO_USER;
	const key = await derive({ password, salt });
	return timingSafeEqual(key, Buffer.from(hash, "hex")) && Boolean(user);
}

// La firma incluye el hash: cambiar la contraseña o quitar al usuario cierra sus sesiones.
function sign({
	payload,
	user,
	secret,
}: {
	payload: string;
	user: User;
	secret: string;
}) {
	return createHmac("sha256", secret)
		.update(`${payload}.${user.hash}`)
		.digest("base64url");
}

export function createSession({
	username,
	now = Date.now(),
	env = process.env,
}: {
	username: string;
	now?: number;
	env?: Env;
}): string | null {
	const { users, secret } = readConfig(env);
	const user = users.get(username);
	if (!user || !secret) return null;
	const expires = Math.floor(now / 1000) + SESSION_SECONDS;
	const payload = `${Buffer.from(username).toString("base64url")}.${expires}`;
	return `${payload}.${sign({ payload, user, secret })}`;
}

export function readSession({
	token,
	now = Date.now(),
	env = process.env,
}: {
	token: string | undefined;
	now?: number;
	env?: Env;
}): string | null {
	const [name, expires, signature, extra] = (token ?? "").split(".");
	if (!name || !expires || !signature || extra !== undefined) return null;
	const { users, secret } = readConfig(env);
	const username = Buffer.from(name, "base64url").toString();
	const user = users.get(username);
	if (!user || !secret) return null;
	const expected = Buffer.from(
		sign({ payload: `${name}.${expires}`, user, secret }),
	);
	const provided = Buffer.from(signature);
	if (
		provided.length !== expected.length ||
		!timingSafeEqual(provided, expected)
	) {
		return null;
	}
	return Number(expires) * 1000 > now ? username : null;
}
