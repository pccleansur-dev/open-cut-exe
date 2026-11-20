// Puente seguro entre la web de OpenCut y la app de escritorio (window.opencutDesktop).
const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("opencutDesktop", {
	getVersion: () => ipcRenderer.invoke("get-version"),
	checkForUpdates: () => ipcRenderer.invoke("check-updates"),
	downloadUpdate: () => ipcRenderer.invoke("download-update"),
	installUpdate: () => ipcRenderer.send("install-update"),
	onUpdateState: (callback) => {
		const handler = (_event, state) => callback(state);
		ipcRenderer.on("update-state", handler);
		return () => ipcRenderer.removeListener("update-state", handler);
	},
});
