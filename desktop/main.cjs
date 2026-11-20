// Proceso principal de la app de escritorio: levanta el servidor local de OpenCut,
// abre su ventana y gestiona las actualizaciones desde los releases de GitHub.
const { app, BrowserWindow, Notification, dialog, ipcMain, shell } = require("electron");
const { spawn } = require("node:child_process");
const http = require("node:http");
const net = require("node:net");
const path = require("node:path");

// Puerto FIJO: el almacenamiento del navegador (proyectos y medios) depende del origen,
// puerto incluido. Si cambiara en cada arranque, los proyectos "desaparecerían".
const PORT = 39217;
const HOST = "127.0.0.1";
const ORIGIN = `http://${HOST}:${PORT}`;
const UPDATE_CHECK_EVERY_MS = 6 * 60 * 60 * 1000;

let mainWindow = null;
let serverProcess = null;
let autoUpdater = null;

function serverDirectory() {
	const base = app.isPackaged ? process.resourcesPath : __dirname;
	return path.join(base, "app", "apps", "web");
}

function isPortBusy() {
	return new Promise((resolve) => {
		const socket = net.createConnection({ port: PORT, host: HOST });
		socket.once("connect", () => {
			socket.destroy();
			resolve(true);
		});
		socket.once("error", () => resolve(false));
	});
}

function startServer() {
	const dir = serverDirectory();
	serverProcess = spawn(process.execPath, [path.join(dir, "server.js")], {
		cwd: dir,
		windowsHide: true,
		env: {
			...process.env,
			ELECTRON_RUN_AS_NODE: "1", // el propio Electron actúa como Node
			NODE_ENV: "production",
			PORT: String(PORT),
			HOSTNAME: HOST,
		},
	});
	serverProcess.on("exit", (code) => {
		serverProcess = null;
		if (!app.isQuitting && code !== 0) {
			dialog.showErrorBox("OpenCut", "El servidor local se detuvo de forma inesperada.");
			app.quit();
		}
	});
}

function waitForServer(timeoutMs = 60000) {
	const started = Date.now();
	return new Promise((resolve, reject) => {
		const attempt = () => {
			const request = http.get(`${ORIGIN}/api/health`, (response) => {
				response.resume();
				resolve();
			});
			request.on("error", () => {
				if (Date.now() - started > timeoutMs) reject(new Error("El servidor no respondió a tiempo"));
				else setTimeout(attempt, 400);
			});
		};
		attempt();
	});
}

function sendUpdateState(state) {
	if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send("update-state", state);
}

function setupUpdater() {
	// electron-updater solo se carga en la app instalada.
	autoUpdater = require("electron-updater").autoUpdater;
	autoUpdater.autoDownload = false;
	autoUpdater.autoInstallOnAppQuit = true;

	let manualCheck = false;
	autoUpdater.on("checking-for-update", () => {
		if (manualCheck) sendUpdateState({ status: "checking" });
	});
	autoUpdater.on("update-available", (info) => {
		sendUpdateState({ status: "available", version: info.version });
		new Notification({
			title: "OpenCut",
			body: `Hay una versión nueva (${info.version}). Pulsa «Actualizar» en la app.`,
		}).show();
	});
	autoUpdater.on("update-not-available", () => {
		if (manualCheck) sendUpdateState({ status: "none" });
	});
	autoUpdater.on("download-progress", (progress) =>
		sendUpdateState({ status: "downloading", percent: progress.percent }),
	);
	autoUpdater.on("update-downloaded", (info) =>
		sendUpdateState({ status: "ready", version: info.version }),
	);
	autoUpdater.on("error", (error) => {
		if (!manualCheck) return; // las comprobaciones automáticas no molestan si fallan
		const text = String(error && error.message ? error.message : error);
		const noReleases = /404|latest\.yml|No published versions|Cannot find/i.test(text);
		sendUpdateState({
			status: "error",
			message: noReleases ? "Aún no hay versiones publicadas" : "No se pudo comprobar. ¿Hay internet?",
		});
	});

	ipcMain.handle("check-updates", async () => {
		manualCheck = true;
		try {
			await autoUpdater.checkForUpdates();
		} catch {
			// El detalle ya llega por el evento "error".
		}
	});
	ipcMain.handle("download-update", () => autoUpdater.downloadUpdate());
	ipcMain.on("install-update", () => {
		app.isQuitting = true;
		autoUpdater.quitAndInstall();
	});

	const silentCheck = () => {
		manualCheck = false;
		autoUpdater.checkForUpdates().catch(() => {});
	};
	setTimeout(silentCheck, 15000);
	setInterval(silentCheck, UPDATE_CHECK_EVERY_MS);
}

function createWindow() {
	mainWindow = new BrowserWindow({
		width: 1440,
		height: 900,
		minWidth: 1000,
		minHeight: 640,
		backgroundColor: "#0b0b0b",
		title: "OpenCut",
		autoHideMenuBar: true,
		webPreferences: {
			preload: path.join(__dirname, "preload.cjs"),
			contextIsolation: true,
			nodeIntegration: false,
		},
	});
	mainWindow.removeMenu();
	mainWindow.webContents.setWindowOpenHandler(({ url }) => {
		if (url.startsWith(ORIGIN)) return { action: "allow" };
		void shell.openExternal(url);
		return { action: "deny" };
	});
	mainWindow.loadURL(`${ORIGIN}/projects`);
	mainWindow.on("closed", () => {
		mainWindow = null;
	});
}

ipcMain.handle("get-version", () => app.getVersion());

if (!app.requestSingleInstanceLock()) {
	app.quit();
} else {
	app.on("second-instance", () => {
		if (mainWindow) {
			if (mainWindow.isMinimized()) mainWindow.restore();
			mainWindow.focus();
		}
	});

	app.whenReady().then(async () => {
		if (await isPortBusy()) {
			dialog.showErrorBox(
				"OpenCut",
				`El puerto ${PORT} ya está en uso por otro programa. Ciérralo e inténtalo de nuevo.`,
			);
			app.quit();
			return;
		}
		startServer();
		try {
			await waitForServer();
		} catch (error) {
			dialog.showErrorBox("OpenCut", String(error.message || error));
			app.quit();
			return;
		}
		createWindow();
		if (app.isPackaged) setupUpdater();
		else {
			ipcMain.handle("check-updates", () =>
				sendUpdateState({ status: "error", message: "Las actualizaciones solo funcionan en la app instalada" }),
			);
			ipcMain.handle("download-update", () => {});
			ipcMain.on("install-update", () => {});
		}
	});

	app.on("before-quit", () => {
		app.isQuitting = true;
		if (serverProcess) serverProcess.kill();
	});
	app.on("window-all-closed", () => app.quit());
}
