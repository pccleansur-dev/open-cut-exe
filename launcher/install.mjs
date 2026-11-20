// Instalador de OpenCut para Windows (sin .exe propio): se ejecuta con el Node instalado.
// Copia la app a %LOCALAPPDATA%\OpenCut, genera el icono y crea los accesos directos.
//
// Uso:  node install.mjs [--no-shortcuts] [--dir <carpeta>]
import { spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { deflateSync } from "node:zlib";
import { installPaths, isHealthy, readJson, writeJson } from "./common.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const packageRoot = resolve(here, "..");
const args = process.argv.slice(2);
const noShortcuts = args.includes("--no-shortcuts");
const dirArg = args.indexOf("--dir");
if (dirArg !== -1 && args[dirArg + 1]) process.env.OPENCUT_HOME = resolve(args[dirArg + 1]);

// --- Icono: cuadrado redondeado en degradado con un triángulo de "play" -----------------------
function crc32(buffer) {
	let crc = 0xffffffff;
	for (const byte of buffer) {
		crc ^= byte;
		for (let k = 0; k < 8; k++) crc = crc & 1 ? (crc >>> 1) ^ 0xedb88320 : crc >>> 1;
	}
	return (crc ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
	const body = Buffer.concat([Buffer.from(type, "ascii"), data]);
	const length = Buffer.alloc(4);
	length.writeUInt32BE(data.length);
	const crc = Buffer.alloc(4);
	crc.writeUInt32BE(crc32(body));
	return Buffer.concat([length, body, crc]);
}

function makeIconPng(size = 256) {
	const radius = size * 0.22;
	const raw = Buffer.alloc((size * 4 + 1) * size);
	const triangle = [
		[size * 0.38, size * 0.27],
		[size * 0.38, size * 0.73],
		[size * 0.76, size * 0.5],
	];
	const sign = (a, b, c) => (a[0] - c[0]) * (b[1] - c[1]) - (b[0] - c[0]) * (a[1] - c[1]);
	const inTriangle = (x, y) => {
		const p = [x, y];
		const d1 = sign(p, triangle[0], triangle[1]);
		const d2 = sign(p, triangle[1], triangle[2]);
		const d3 = sign(p, triangle[2], triangle[0]);
		return !((d1 < 0 || d2 < 0 || d3 < 0) && (d1 > 0 || d2 > 0 || d3 > 0));
	};
	for (let y = 0; y < size; y++) {
		const row = y * (size * 4 + 1);
		raw[row] = 0;
		for (let x = 0; x < size; x++) {
			// Distancia al rectángulo redondeado para suavizar las esquinas.
			const dx = Math.max(Math.abs(x + 0.5 - size / 2) - (size / 2 - radius), 0);
			const dy = Math.max(Math.abs(y + 0.5 - size / 2) - (size / 2 - radius), 0);
			const edge = Math.hypot(dx, dy) - radius;
			const alpha = Math.max(0, Math.min(1, 0.5 - edge));
			const t = (x + y) / (size * 2);
			let r = 37 + (139 - 37) * t;
			let g = 103 + (92 - 103) * t;
			let b = 236 + (246 - 236) * t;
			if (inTriangle(x + 0.5, y + 0.5)) [r, g, b] = [255, 255, 255];
			const offset = row + 1 + x * 4;
			raw[offset] = r;
			raw[offset + 1] = g;
			raw[offset + 2] = b;
			raw[offset + 3] = Math.round(alpha * 255);
		}
	}
	const header = Buffer.alloc(13);
	header.writeUInt32BE(size, 0);
	header.writeUInt32BE(size, 4);
	header[8] = 8; // profundidad de bits
	header[9] = 6; // RGBA
	return Buffer.concat([
		Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
		pngChunk("IHDR", header),
		pngChunk("IDAT", deflateSync(raw)),
		pngChunk("IEND", Buffer.alloc(0)),
	]);
}

function makeIco() {
	const png = makeIconPng(256);
	const header = Buffer.alloc(22);
	header.writeUInt16LE(0, 0);
	header.writeUInt16LE(1, 2); // tipo: icono
	header.writeUInt16LE(1, 4); // una imagen
	header[6] = 0; // 0 = 256 px
	header[7] = 0;
	header.writeUInt16LE(1, 10); // planos
	header.writeUInt16LE(32, 12); // bits por píxel
	header.writeUInt32LE(png.length, 14);
	header.writeUInt32LE(22, 18);
	return Buffer.concat([header, png]);
}

// --- Accesos directos --------------------------------------------------------------------------
const quote = (value) => String(value).replace(/'/g, "''");

function powershell(script) {
	return spawnSync("powershell.exe", ["-NoProfile", "-Command", script], {
		encoding: "utf8",
		windowsHide: true,
	});
}

function folder(name) {
	const result = powershell(`[Environment]::GetFolderPath('${name}')`);
	return result.stdout.trim();
}

function createShortcut({ file, nodePath, launcherPath, icon, workDir }) {
	mkdirSync(dirname(file), { recursive: true });
	const argumentsText = `-NoProfile -WindowStyle Hidden -Command "& '${nodePath}' '${launcherPath}'"`;
	const result = powershell(
		`$s=(New-Object -ComObject WScript.Shell).CreateShortcut('${quote(file)}');` +
			`$s.TargetPath='powershell.exe';$s.Arguments='${quote(argumentsText)}';` +
			`$s.WorkingDirectory='${quote(workDir)}';$s.IconLocation='${quote(icon)}';` +
			`$s.Description='OpenCut';$s.WindowStyle=7;$s.Save()`,
	);
	return result.status === 0;
}

// --- Instalación -------------------------------------------------------------------------------
if (await isHealthy()) {
	console.error("OpenCut está abierto. Ciérralo y vuelve a ejecutar la instalación.");
	process.exit(1);
}

const info = readJson(join(packageRoot, "package-info.json"));
if (!info?.version || !existsSync(join(packageRoot, "app", "apps", "web", "server.js"))) {
	console.error("Este paquete está incompleto: falta la carpeta app o package-info.json.");
	process.exit(1);
}

const paths = installPaths();
const versionDir = join(paths.versions, info.version);
console.log(`Instalando OpenCut ${info.version} en ${paths.root} ...`);

rmSync(versionDir, { recursive: true, force: true });
mkdirSync(paths.versions, { recursive: true });
rmSync(paths.launcher, { recursive: true, force: true });
cpSync(here, paths.launcher, { recursive: true });
cpSync(join(packageRoot, "app"), join(versionDir, "app"), { recursive: true });
writeJson(paths.current, { version: info.version, installedAt: new Date().toISOString() });

const iconPath = join(paths.launcher, "icon.ico");
writeFileSync(iconPath, makeIco());

if (!noShortcuts) {
	const launcherPath = join(paths.launcher, "launcher.mjs");
	// OPENCUT_SHORTCUTS_DIR existe para probar sin tocar el escritorio real.
	const testDir = process.env.OPENCUT_SHORTCUTS_DIR;
	const links = testDir
		? [join(testDir, "OpenCut-escritorio.lnk"), join(testDir, "OpenCut-inicio.lnk")]
		: [join(folder("Desktop"), "OpenCut.lnk"), join(folder("Programs"), "OpenCut.lnk")];
	for (const file of links) {
		const ok = createShortcut({
			file,
			nodePath: process.execPath,
			launcherPath,
			icon: iconPath,
			workDir: paths.launcher,
		});
		console.log(`${ok ? "Acceso directo creado" : "No se pudo crear"}: ${file}`);
	}
}

console.log("\nListo. Abre OpenCut desde el acceso directo del escritorio.");
console.log(`Tus proyectos se guardan en ${paths.profile} (se conservan al actualizar).`);
