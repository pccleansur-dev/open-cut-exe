// Actualizador de OpenCut: consulta los releases de GitHub, descarga la versión nueva y la deja lista.
// El servidor lo invoca desde /api/desktop/update; también se puede usar a mano:
//   node update.mjs check | download | apply | state
//
// Flujo:
//   check    -> busca en GitHub el último release y lo compara con la versión instalada.
//   download -> baja OpenCut-<versión>-win.zip, la descomprime y la deja en versions/<versión>.
//   apply    -> pasa la versión actual a la nueva (el lanzador reinicia el servidor después).
import { spawnSync } from "node:child_process";
import {
	cpSync,
	createWriteStream,
	existsSync,
	mkdirSync,
	readdirSync,
	rmSync,
} from "node:fs";
import { join } from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { fileURLToPath } from "node:url";
import { REPO, currentVersion, installPaths, installRoot, readJson, writeJson } from "./common.mjs";

// OPENCUT_UPDATE_API permite apuntar a un servidor de pruebas en lugar de GitHub.
const API = process.env.OPENCUT_UPDATE_API || "https://api.github.com";
const root = installRoot();
const paths = installPaths(root);

export function compareVersions(a, b) {
	const left = String(a).split(".").map((part) => Number.parseInt(part, 10) || 0);
	const right = String(b).split(".").map((part) => Number.parseInt(part, 10) || 0);
	for (let i = 0; i < 3; i++) {
		const difference = (left[i] ?? 0) - (right[i] ?? 0);
		if (difference !== 0) return difference;
	}
	return 0;
}

function setState(state) {
	writeJson(paths.updateState, { ...state, at: Date.now() });
}

export function getState() {
	return { current: currentVersion(root), ...readJson(paths.updateState, { status: "idle" }) };
}

async function check() {
	setState({ status: "checking" });
	try {
		const response = await fetch(`${API}/repos/${REPO}/releases/latest`, {
			headers: { Accept: "application/vnd.github+json", "User-Agent": "OpenCut-updater" },
		});
		if (response.status === 404) {
			setState({ status: "none", message: "Aún no hay versiones publicadas" });
			return;
		}
		if (!response.ok) throw new Error(`GitHub respondió ${response.status}`);

		const release = await response.json();
		const version = String(release.tag_name ?? "").replace(/^v/, "");
		const asset = (release.assets ?? []).find((item) => item.name === `OpenCut-${version}-win.zip`);
		if (!version || !asset) {
			setState({ status: "error", message: "La versión nueva no incluye el archivo para Windows" });
			return;
		}
		if (compareVersions(version, currentVersion(root) ?? "0.0.0") <= 0) {
			setState({ status: "none" });
			return;
		}
		setState({ status: "available", version, assetUrl: asset.browser_download_url, size: asset.size });
	} catch {
		setState({ status: "error", message: "No se pudo comprobar. ¿Hay internet?" });
	}
}

async function download() {
	const state = readJson(paths.updateState, {});
	if (state.status !== "available" || !state.assetUrl) return;
	const { version, assetUrl } = state;
	const downloads = join(root, "download");
	const zipPath = join(downloads, `OpenCut-${version}-win.zip`);
	const extractDir = join(downloads, `extract-${version}`);

	try {
		rmSync(downloads, { recursive: true, force: true });
		mkdirSync(extractDir, { recursive: true });
		setState({ status: "downloading", version, percent: 0 });

		const response = await fetch(assetUrl, { headers: { "User-Agent": "OpenCut-updater" } });
		if (!response.ok || !response.body) throw new Error(`Descarga fallida (${response.status})`);
		const total = Number(response.headers.get("content-length")) || state.size || 0;
		let received = 0;
		let lastWrite = 0;
		const source = Readable.fromWeb(response.body);
		source.on("data", (chunk) => {
			received += chunk.length;
			if (total && Date.now() - lastWrite > 400) {
				lastWrite = Date.now();
				setState({ status: "downloading", version, percent: (received / total) * 100 });
			}
		});
		await pipeline(source, createWriteStream(zipPath));

		// El tar de Windows (bsdtar) descomprime zip.
		const windowsTar = join(process.env.SystemRoot || "C:\\Windows", "System32", "tar.exe");
		const unpack = spawnSync(existsSync(windowsTar) ? windowsTar : "tar", ["-xf", zipPath, "-C", extractDir], {
			windowsHide: true,
		});
		if (unpack.status !== 0) throw new Error("No se pudo descomprimir la actualización");

		const packageDir = join(extractDir, readdirSync(extractDir)[0] ?? "");
		const info = readJson(join(packageDir, "package-info.json"));
		if (info?.version !== version || !existsSync(join(packageDir, "app", "apps", "web", "server.js"))) {
			throw new Error("El paquete descargado está incompleto");
		}

		const versionDir = join(paths.versions, version);
		rmSync(versionDir, { recursive: true, force: true });
		mkdirSync(versionDir, { recursive: true });
		cpSync(join(packageDir, "app"), join(versionDir, "app"), { recursive: true });
		// Se actualizan también los scripts del lanzador (el que está en marcha ya está cargado en memoria).
		cpSync(join(packageDir, "launcher"), paths.launcher, { recursive: true });

		rmSync(downloads, { recursive: true, force: true });
		setState({ status: "ready", version });
	} catch (error) {
		rmSync(downloads, { recursive: true, force: true });
		setState({ status: "error", message: error?.message ?? "No se pudo descargar la actualización" });
	}
}

function apply() {
	const state = readJson(paths.updateState, {});
	if (state.status !== "ready" || !state.version) return;
	const previous = currentVersion(root);
	writeJson(paths.current, { version: state.version, updatedAt: new Date().toISOString() });
	// Se conserva la versión anterior por si hay que volver atrás; el resto se borra.
	for (const entry of existsSync(paths.versions) ? readdirSync(paths.versions) : []) {
		if (entry !== state.version && entry !== previous) {
			rmSync(join(paths.versions, entry), { recursive: true, force: true });
		}
	}
	setState({ status: "none" });
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
	const action = process.argv[2];
	if (action === "check") await check();
	else if (action === "download") await download();
	else if (action === "apply") apply();
	console.log(JSON.stringify(getState()));
}
