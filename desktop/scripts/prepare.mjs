// Copia la compilación de producción de la web (modo "standalone" de Next) a desktop/app,
// que es lo que se empaqueta dentro del instalador.
// Antes hay que compilar: OPENCUT_DESKTOP_BUILD=1 NODE_ENV=production next build (en apps/web).
import { cpSync, existsSync, readdirSync, rmSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const desktop = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const web = join(desktop, "..", "apps", "web");
const build = join(web, ".next-desktop");
const target = join(desktop, "app");

if (!existsSync(join(build, "standalone", "apps", "web", "server.js"))) {
	console.error(
		"No hay compilación de producción. Ejecuta en apps/web:\n" +
			"  OPENCUT_DESKTOP_BUILD=1 NODE_ENV=production node node_modules/next/dist/bin/next build",
	);
	process.exit(1);
}

rmSync(target, { recursive: true, force: true });
// dereference: el almacén de bun usa enlaces simbólicos; el instalador necesita los archivos reales.
cpSync(join(build, "standalone"), target, { recursive: true, dereference: true });
cpSync(join(build, "static"), join(target, "apps", "web", ".next-desktop", "static"), {
	recursive: true,
});
if (existsSync(join(web, "public"))) {
	cpSync(join(web, "public"), join(target, "apps", "web", "public"), { recursive: true });
}
// Poda: al seguir los enlaces simbólicos, `next` queda copiado varias veces (165 MB cada una) y
// TypeScript no se usa en ejecución. El servidor solo necesita la copia de apps/web/node_modules.
const nm = join(target, "node_modules");
const bun = join(nm, ".bun");

// Las dependencias de `next` (styled-jsx, @swc/helpers, react...) estaban junto a su copia del
// almacén de bun. Se suben a node_modules (que Node sí recorre) antes de borrar los duplicados.
if (existsSync(bun)) {
	for (const entry of readdirSync(bun)) {
		if (!entry.startsWith("next@")) continue;
		const inner = join(bun, entry, "node_modules");
		if (!existsSync(inner)) continue;
		for (const name of readdirSync(inner)) {
			if (name === "next") continue;
			const destination = join(nm, name);
			if (!existsSync(destination)) cpSync(join(inner, name), destination, { recursive: true });
		}
	}
}
const prune = [
	join(nm, "typescript"),
	join(nm, "next"),
	join(bun, "node_modules", "typescript"),
	join(bun, "node_modules", "next"),
];
if (existsSync(bun)) {
	for (const entry of readdirSync(bun)) {
		if (entry.startsWith("typescript@") || entry.startsWith("next@")) prune.push(join(bun, entry));
	}
}
for (const path of prune) rmSync(path, { recursive: true, force: true });

console.log("[prepare] App copiada a desktop/app (podada)");
