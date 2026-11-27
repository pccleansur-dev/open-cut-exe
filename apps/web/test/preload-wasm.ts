/**
 * Bun no sabe importar el WASM tal como lo empaqueta wasm-bindgen para el navegador.
 * Antes de las pruebas se instancia a mano y se sustituye el módulo `opencut-wasm`
 * por el mismo código ya conectado.
 */
import { mock } from "bun:test";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";

const folder = dirname(Bun.resolveSync("opencut-wasm/package.json", import.meta.dir));
const glue = await import(join(folder, "opencut_wasm_bg.js"));
const { instance } = await WebAssembly.instantiate(
	readFileSync(join(folder, "opencut_wasm_bg.wasm")),
	{ "./opencut_wasm_bg.js": glue },
);
glue.__wbg_set_wasm(instance.exports);
(instance.exports.__wbindgen_start as () => void)();

mock.module("opencut-wasm", () => ({ ...glue }));
