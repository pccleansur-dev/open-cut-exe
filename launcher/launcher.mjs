// Lanzador de OpenCut: arranca el servidor local y abre la app en una ventana propia de Chrome o Edge.
// Se ejecuta con el Node instalado (firmado por Node.js), así que Windows no lo bloquea como haría
// con un .exe propio sin firmar.
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, openSync, rmSync } from "node:fs";
import { dirname, join } from "node:path";
import {
	HOST,
	ORIGIN,
	PORT,
	currentVersion,
	findBrowser,
	installPaths,
	installRoot,
	isHealthy,
	serverEntry,
	showMessage,
	waitHealthy,
} from "./common.mjs";

const root = installRoot();
const paths = installPaths(root);
mkdirSync(paths.logs, { recursive: true });
mkdirSync(paths.profile, { recursive: true });

function startServer() {
	const version = currentVersion(root);
	if (!version) {
		showMessage("OpenCut no está instalado correctamente (falta la versión actual). Vuelve a instalarlo.");
		return null;
	}
	const entry = serverEntry(version, root);
	if (!existsSync(entry)) {
		showMessage(`No se encuentra el servidor de OpenCut ${version}. Vuelve a instalarlo.`);
		return null;
	}
	const log = openSync(join(paths.logs, "server.log"), "a");
	return spawn(process.execPath, [entry], {
		cwd: dirname(entry),
		windowsHide: true,
		stdio: ["ignore", log, log],
		env: {
			...process.env,
			NODE_ENV: "production",
			PORT: String(PORT),
			HOSTNAME: HOST,
			OPENCUT_LAUNCHER: "1",
			OPENCUT_HOME: root,
		},
	});
}

let server = null;
let stopping = false;
const restartFlag = join(root, "restart.flag");

function launchServer() {
	const child = startServer();
	if (!child) return null;
	child.on("exit", () => {
		if (stopping || child !== server) return;
		// Tras una actualización el servidor se cierra a propósito (deja una marca): se vuelve a
		// arrancar y ya usa la versión nueva.
		if (existsSync(restartFlag)) {
			rmSync(restartFlag, { force: true });
			server = launchServer();
		}
	});
	return child;
}

async function main() {
	let startedHere = false;
	if (!(await isHealthy())) {
		server = launchServer();
		if (!server) return;
		startedHere = true;
		if (!(await waitHealthy())) {
			server.kill();
			showMessage(`OpenCut no arrancó. Revisa el registro: ${join(paths.logs, "server.log")}`);
			return;
		}
	}

	const browser = findBrowser();
	if (!browser) {
		// Sin Chrome ni Edge: se abre el navegador predeterminado y el servidor sigue encendido.
		spawn("cmd.exe", ["/c", "start", "", `${ORIGIN}/projects`], { windowsHide: true, stdio: "ignore" });
		showMessage("No encontré Chrome ni Edge, abrí tu navegador predeterminado. Para cerrar OpenCut del todo, cierra la sesión o reinicia el equipo.");
		return;
	}

	// Perfil propio: la ventana es independiente de tu navegador y guarda ahí tus proyectos.
	const window = spawn(
		browser,
		[
			`--app=${ORIGIN}/projects`,
			`--user-data-dir=${paths.profile}`,
			"--no-first-run",
			"--no-default-browser-check",
			"--window-size=1440,900",
		],
		{ stdio: "ignore" },
	);
	await new Promise((resolve) => window.on("exit", resolve));

	// Solo se apaga el servidor si lo encendió este lanzador.
	stopping = true;
	if (startedHere && server) server.kill();
}

main().catch((error) => {
	showMessage(`Error al iniciar OpenCut: ${error?.message ?? error}`);
	process.exit(1);
});
