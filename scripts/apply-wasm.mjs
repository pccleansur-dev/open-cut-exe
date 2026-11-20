// Copia el WASM propio (vendor/opencut-wasm) sobre el paquete `opencut-wasm` instalado.
// Se ejecuta tras `bun install` para que la instalación no pise los shaders nuevos.
import { copyFileSync, existsSync, readdirSync, realpathSync, rmSync, statSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const vendor = join(root, "vendor", "opencut-wasm");
const FILES = ["opencut_wasm.js", "opencut_wasm_bg.js", "opencut_wasm_bg.wasm", "opencut_wasm.d.ts"];

if (!FILES.every((file) => existsSync(join(vendor, file)))) {
	console.warn("[apply-wasm] Falta vendor/opencut-wasm: no se aplica nada.");
	process.exit(0);
}

// Localiza todas las copias reales del paquete instalado (enlaces incluidos).
const targets = new Set();
const direct = join(root, "node_modules", "opencut-wasm");
if (existsSync(direct)) targets.add(realpathSync(direct));
const bunStore = join(root, "node_modules", ".bun");
if (existsSync(bunStore)) {
	for (const entry of readdirSync(bunStore)) {
		if (!entry.startsWith("opencut-wasm@")) continue;
		const dir = join(bunStore, entry, "node_modules", "opencut-wasm");
		if (existsSync(dir)) targets.add(realpathSync(dir));
	}
}

if (targets.size === 0) {
	console.warn("[apply-wasm] No hay opencut-wasm instalado todavía.");
	process.exit(0);
}

for (const target of targets) {
	let updated = 0;
	for (const file of FILES) {
		const from = join(vendor, file);
		const to = join(target, file);
		if (existsSync(to) && statSync(to).size === statSync(from).size) continue;
		// Se borra antes de copiar: el almacén de bun usa enlaces duros compartidos con su caché.
		rmSync(to, { force: true });
		copyFileSync(from, to);
		updated++;
	}
	console.log(`[apply-wasm] ${target}: ${updated === 0 ? "ya estaba al día" : `${updated} archivo(s) actualizados`}`);
}
