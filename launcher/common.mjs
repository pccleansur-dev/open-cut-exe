// Utilidades compartidas del lanzador de OpenCut para Windows (sin .exe propio).
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import http from "node:http";
import os from "node:os";
import { dirname, join } from "node:path";

// Puerto FIJO: el almacenamiento del navegador (proyectos y medios) depende del origen,
// puerto incluido. Si cambiara, los proyectos "desaparecerían".
export const PORT = 39217;
export const HOST = "127.0.0.1";
export const ORIGIN = `http://${HOST}:${PORT}`;
export const REPO = "pccleansur-dev/open-cut-exe";

export function installRoot() {
	return (
		process.env.OPENCUT_HOME ||
		join(process.env.LOCALAPPDATA || join(os.homedir(), "AppData", "Local"), "OpenCut")
	);
}

export function installPaths(root = installRoot()) {
	return {
		root,
		launcher: join(root, "launcher"),
		versions: join(root, "versions"),
		profile: join(root, "profile"),
		logs: join(root, "logs"),
		current: join(root, "current.json"),
		updateState: join(root, "update-state.json"),
	};
}

export function readJson(file, fallback = null) {
	try {
		return JSON.parse(readFileSync(file, "utf8"));
	} catch {
		return fallback;
	}
}

export function writeJson(file, data) {
	mkdirSync(dirname(file), { recursive: true });
	writeFileSync(file, JSON.stringify(data, null, 2));
}

export function currentVersion(root = installRoot()) {
	return readJson(installPaths(root).current)?.version ?? null;
}

export function serverEntry(version, root = installRoot()) {
	return join(installPaths(root).versions, version, "app", "apps", "web", "server.js");
}

export function isHealthy(timeoutMs = 1500) {
	return new Promise((resolve) => {
		const request = http.get(`${ORIGIN}/api/health`, { timeout: timeoutMs }, (response) => {
			response.resume();
			resolve(response.statusCode === 200);
		});
		request.on("timeout", () => {
			request.destroy();
			resolve(false);
		});
		request.on("error", () => resolve(false));
	});
}

export async function waitHealthy(timeoutMs = 60000) {
	const started = Date.now();
	while (Date.now() - started < timeoutMs) {
		if (await isHealthy()) return true;
		await new Promise((resolve) => setTimeout(resolve, 400));
	}
	return false;
}

/** Busca Chrome o Edge (los dos admiten el modo "aplicación" con ventana propia). */
export function findBrowser() {
	const programFiles = process.env.ProgramFiles || "C:\\Program Files";
	const programFilesX86 = process.env["ProgramFiles(x86)"] || "C:\\Program Files (x86)";
	const localAppData = process.env.LOCALAPPDATA || "";
	const candidates = [
		join(programFiles, "Google", "Chrome", "Application", "chrome.exe"),
		join(programFilesX86, "Google", "Chrome", "Application", "chrome.exe"),
		join(localAppData, "Google", "Chrome", "Application", "chrome.exe"),
		join(programFilesX86, "Microsoft", "Edge", "Application", "msedge.exe"),
		join(programFiles, "Microsoft", "Edge", "Application", "msedge.exe"),
	];
	return candidates.find((candidate) => candidate && existsSync(candidate)) ?? null;
}

/** Muestra un cuadro de mensaje de Windows (el lanzador corre sin consola visible). */
export function showMessage(text, title = "OpenCut") {
	const escape = (value) => String(value).replace(/'/g, "''");
	spawnSync(
		"powershell.exe",
		[
			"-NoProfile",
			"-Command",
			`Add-Type -AssemblyName PresentationFramework; [void][System.Windows.MessageBox]::Show('${escape(text)}','${escape(title)}')`,
		],
		{ windowsHide: true },
	);
}
