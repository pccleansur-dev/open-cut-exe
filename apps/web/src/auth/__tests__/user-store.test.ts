import { describe, expect, test } from "bun:test";
import { randomBytes, scryptSync } from "node:crypto";
import { mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createSession, readSession, verifyPassword } from "../access";
import {
	createUser,
	deleteUser,
	isAdmin,
	listUsers,
	setDisabled,
	setPassword,
} from "../user-store";

function entry(username: string, password: string) {
	const salt = randomBytes(16);
	const hash = scryptSync(password, salt, 64);
	return `${username}:${salt.toString("hex")}:${hash.toString("hex")}`;
}

async function makeEnv() {
	return {
		OPENCUT_DATA_DIR: await mkdtemp(join(tmpdir(), "oc-users-")),
		OPENCUT_AUTH_USERS: `${entry("admin", "clave-admin-1")},${entry("miguel", "clave-miguel-1")}`,
		OPENCUT_AUTH_SECRET: "s".repeat(48),
	};
}

describe("gestión de usuarios", () => {
	test("los usuarios de la variable pasan al panel y conservan su contraseña", async () => {
		const env = await makeEnv();
		expect(listUsers(env).map((user) => user.username)).toEqual(["admin", "miguel"]);
		expect(await verifyPassword({ username: "miguel", password: "clave-miguel-1", env })).toBe(true);
		deleteUser({ username: "miguel", env });
		// Aunque siga en la variable, no revive.
		expect(await verifyPassword({ username: "miguel", password: "clave-miguel-1", env })).toBe(false);
	});

	test("crear, suspender y cambiar contraseña se aplican a la sesión", async () => {
		const env = await makeEnv();
		await createUser({ username: "juan", password: "contraseña-larga", env });
		expect(isAdmin({ username: "juan", env })).toBe(false);
		const token = createSession({ username: "juan", env }) as string;
		setDisabled({ username: "juan", disabled: true, env });
		expect(readSession({ token, env })).toBeNull();
		setDisabled({ username: "juan", disabled: false, env });
		expect(readSession({ token, env })).toBe("juan");
		await setPassword({ username: "juan", password: "otra-contraseña", env });
		expect(readSession({ token, env })).toBeNull();
	});

	test("el administrador no se puede tocar ni duplicar", async () => {
		const env = await makeEnv();
		expect(() => deleteUser({ username: "admin", env })).toThrow();
		await expect(createUser({ username: "admin", password: "contraseña-larga", env })).rejects.toThrow();
		await expect(createUser({ username: "corta", password: "123", env })).rejects.toThrow();
		await expect(createUser({ username: "Con Espacio", password: "contraseña-larga", env })).rejects.toThrow();
	});

	test("con el archivo dañado solo entra el administrador y no se pisa", async () => {
		const env = await makeEnv();
		await writeFile(join(env.OPENCUT_DATA_DIR, "users.json"), "{roto");
		expect(await verifyPassword({ username: "admin", password: "clave-admin-1", env })).toBe(true);
		expect(await verifyPassword({ username: "miguel", password: "clave-miguel-1", env })).toBe(false);
		await expect(createUser({ username: "juan", password: "contraseña-larga", env })).rejects.toThrow();
	});
});
