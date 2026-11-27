import { describe, expect, test } from "bun:test";
import { mkdtemp, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
	createAiToken,
	findAiTokenOwner,
	getAiTokenDate,
	revokeAiToken,
} from "../token-store";

const entry = (name: string) => `${name}:${"a".repeat(32)}:${"b".repeat(128)}`;

async function makeEnv() {
	return {
		OPENCUT_DATA_DIR: await mkdtemp(join(tmpdir(), "oc-")),
		OPENCUT_AUTH_USERS: `${entry("ana")},${entry("beto")}`,
	};
}

describe("tokens de IA", () => {
	test("cada token identifica solo a su dueño y no se guarda en claro", async () => {
		const env = await makeEnv();
		const [ana, beto] = await Promise.all([
			createAiToken({ username: "ana", env }),
			createAiToken({ username: "beto", env }),
		]);
		expect(await findAiTokenOwner({ token: ana, env })).toBe("ana");
		expect(await findAiTokenOwner({ token: beto, env })).toBe("beto");
		const stored = await readFile(join(env.OPENCUT_DATA_DIR, "ai-tokens.json"), "utf8");
		expect(stored).not.toContain(ana);
	});

	test("regenerar, anular o quitar al usuario deja el token sin efecto", async () => {
		const env = await makeEnv();
		const first = await createAiToken({ username: "ana", env });
		const second = await createAiToken({ username: "ana", env });
		expect(await findAiTokenOwner({ token: first, env })).toBeNull();
		expect(
			await findAiTokenOwner({
				token: second,
				env: { ...env, OPENCUT_AUTH_USERS: entry("beto") },
			}),
		).toBeNull();
		await revokeAiToken({ username: "ana", env });
		expect(await findAiTokenOwner({ token: second, env })).toBeNull();
		expect(await getAiTokenDate({ username: "ana", env })).toBeNull();
	});
});
