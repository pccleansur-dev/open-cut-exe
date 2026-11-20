// Compila rust/wasm dentro de Docker (sin Visual Studio) y actualiza vendor/opencut-wasm.
import { spawnSync } from "node:child_process";
import { copyFileSync, mkdirSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const run = (cmd, args) => {
	const result = spawnSync(cmd, args, { stdio: "inherit", cwd: root });
	if (result.status !== 0) process.exit(result.status ?? 1);
};

run("docker", ["build", "-t", "opencut-wasm-builder", join("scripts", "wasm-builder")]);
run("docker", [
	"run", "--rm",
	"-v", `${root}:/work`,
	"-v", "opencut-cargo-cache:/usr/local/cargo/registry",
	"-e", "CARGO_TARGET_DIR=/tmp/target",
	"opencut-wasm-builder",
	"wasm-pack", "build", "rust/wasm", "--target", "bundler", "--out-dir", "pkg",
]);

mkdirSync(join(root, "vendor", "opencut-wasm"), { recursive: true });
for (const file of ["opencut_wasm.js", "opencut_wasm_bg.js", "opencut_wasm_bg.wasm", "opencut_wasm.d.ts"]) {
	copyFileSync(join(root, "rust", "wasm", "pkg", file), join(root, "vendor", "opencut-wasm", file));
}
run("node", [join("scripts", "apply-wasm.mjs")]);
console.log("[build-wasm-docker] Listo: vendor/opencut-wasm actualizado y aplicado.");
