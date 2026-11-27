import { describe, expect, test } from "bun:test";
import { randomBytes, scryptSync } from "node:crypto";
import {
	createSession,
	isAuthEnabled,
	readSession,
	SESSION_SECONDS,
	verifyPassword,
} from "../access";

function entry(username: string, password: string) {
	const salt = randomBytes(16);
	const hash = scryptSync(password, salt, 64);
	return `${username}:${salt.toString("hex")}:${hash.toString("hex")}`;
}

const env = {
	OPENCUT_AUTH_USERS: `${entry("ana", "clave-uno")},${entry("beto", "clave-dos")}`,
	OPENCUT_AUTH_SECRET: "s".repeat(48),
};

describe("acceso", () => {
	test("acepta solo la contraseña del usuario", async () => {
		expect(await verifyPassword({ username: "ana", password: "clave-uno", env })).toBe(true);
		expect(await verifyPassword({ username: "ana", password: "clave-dos", env })).toBe(false);
		expect(await verifyPassword({ username: "otro", password: "clave-uno", env })).toBe(false);
	});

	test("la sesión vence y no se puede alterar", () => {
		const token = createSession({ username: "ana", now: 0, env }) as string;
		expect(readSession({ token, now: 1000, env })).toBe("ana");
		expect(readSession({ token, now: SESSION_SECONDS * 1000 + 1, env })).toBeNull();
		const [, expires, signature] = token.split(".");
		const forged = `${Buffer.from("beto").toString("base64url")}.${expires}.${signature}`;
		expect(readSession({ token: forged, now: 1000, env })).toBeNull();
	});

	test("quitar al usuario o cambiar su clave cierra la sesión", () => {
		const token = createSession({ username: "ana", env }) as string;
		for (const users of [entry("beto", "x"), entry("ana", "clave-uno")]) {
			expect(readSession({ token, env: { ...env, OPENCUT_AUTH_USERS: users } })).toBeNull();
		}
	});

	test("si se exige login y falta configuración, no entra nadie", () => {
		const broken = { OPENCUT_AUTH_REQUIRED: "1" };
		expect(isAuthEnabled(broken)).toBe(true);
		expect(createSession({ username: "ana", env: broken })).toBeNull();
		expect(isAuthEnabled({})).toBe(false);
	});
});
