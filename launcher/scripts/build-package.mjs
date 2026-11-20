// Arma el paquete de distribución de OpenCut para Windows: launcher/dist/OpenCut-<versión>-win.zip
//
// Requisitos previos:
//   1. En apps/web: OPENCUT_DESKTOP_BUILD=1 NODE_ENV=production node node_modules/next/dist/bin/next build
//   2. En desktop:  node scripts/prepare.mjs   (copia y poda la compilación en desktop/app)
import { spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const launcher = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const repo = resolve(launcher, "..");
const appSource = join(repo, "desktop", "app");

if (!existsSync(join(appSource, "apps", "web", "server.js"))) {
	console.error("Falta desktop/app. Compila la web y ejecuta `node scripts/prepare.mjs` en desktop.");
	process.exit(1);
}

const { version } = JSON.parse((await import("node:fs")).readFileSync(join(launcher, "version.json"), "utf8"));
const name = `OpenCut-${version}-win`;
const dist = join(launcher, "dist");
const target = join(dist, name);

rmSync(target, { recursive: true, force: true });
rmSync(join(dist, `${name}.zip`), { force: true });
mkdirSync(join(target, "launcher"), { recursive: true });

// Scripts del lanzador (sin la carpeta scripts ni dist).
for (const entry of readdirSync(launcher)) {
	if (entry.endsWith(".mjs") || entry === "version.json") {
		cpSync(join(launcher, entry), join(target, "launcher", entry));
	}
}
cpSync(appSource, join(target, "app"), { recursive: true });
writeFileSync(join(target, "package-info.json"), JSON.stringify({ version }, null, 2));

writeFileSync(
	join(target, "Instalar OpenCut.cmd"),
	[
		"@echo off",
		"where node >nul 2>nul",
		"if errorlevel 1 (",
		"  echo Necesitas instalar Node.js primero: https://nodejs.org",
		"  pause",
		"  exit /b 1",
		")",
		'node "%~dp0launcher\\install.mjs"',
		"pause",
		"",
	].join("\r\n"),
);
writeFileSync(
	join(target, "Desinstalar OpenCut.cmd"),
	[
		"@echo off",
		'node "%OPENCUT_HOME%\\launcher\\uninstall.mjs" 2>nul || node "%LOCALAPPDATA%\\OpenCut\\launcher\\uninstall.mjs"',
		"pause",
		"",
	].join("\r\n"),
);
writeFileSync(
	join(target, "LEEME.txt"),
	[
		`OpenCut ${version} para Windows`,
		"",
		"1. Instala Node.js (https://nodejs.org) si no lo tienes.",
		"2. Haz doble clic en 'Instalar OpenCut.cmd'.",
		"3. Abre OpenCut desde el acceso directo del escritorio.",
		"",
		"Tus proyectos se guardan en %LOCALAPPDATA%\\OpenCut\\profile y se conservan al actualizar.",
		"Para actualizar usa el boton 'Actualizar' dentro de la app.",
		"",
	].join("\r\n"),
);

// Windows trae tar (bsdtar), que sabe crear zip.
// El tar de Windows (bsdtar) está en System32; el de Git Bash no admite --options.
const windowsTar = join(process.env.SystemRoot || "C:\\Windows", "System32", "tar.exe");
const result = spawnSync(
	existsSync(windowsTar) ? windowsTar : "tar",
	["-a", "-c", "--options", "zip:compression=deflate", "-f", `${name}.zip`, name],
	{ cwd: dist, stdio: "inherit" },
);
if (result.status !== 0) process.exit(result.status ?? 1);
console.log(`[build-package] Listo: ${join(dist, `${name}.zip`)}`);
