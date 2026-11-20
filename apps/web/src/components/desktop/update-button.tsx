"use client";

import { useEffect, useState } from "react";

/**
 * Botón "Actualizar" de la app instalada en Windows. Solo aparece cuando la web corre dentro de
 * la aplicación de escritorio (que expone `window.opencutDesktop`); en el navegador no se muestra.
 */

export type DesktopUpdateState = {
	status: "idle" | "checking" | "none" | "available" | "downloading" | "ready" | "error";
	version?: string;
	percent?: number;
	message?: string;
};

export interface OpencutDesktopApi {
	getVersion(): Promise<string>;
	checkForUpdates(): Promise<void>;
	downloadUpdate(): Promise<void>;
	installUpdate(): void;
	onUpdateState(callback: (state: DesktopUpdateState) => void): () => void;
}

declare global {
	interface Window {
		opencutDesktop?: OpencutDesktopApi;
	}
}

const UPDATE_ENDPOINT = "/api/desktop/update";

type LauncherState = {
	launcher?: boolean;
	current?: string;
	status?: string;
	version?: string;
	percent?: number;
	message?: string;
};

function toUiState(state: LauncherState): DesktopUpdateState {
	switch (state.status) {
		case "checking":
		case "none":
		case "available":
		case "ready":
			return { status: state.status, version: state.version, message: state.message };
		case "downloading":
			return { status: "downloading", version: state.version, percent: state.percent ?? 0 };
		case "error":
			return { status: "error", message: state.message };
		default:
			return { status: "idle" };
	}
}

async function launcherRequest(method: "GET" | "POST", action?: string): Promise<LauncherState> {
	const response = await fetch(UPDATE_ENDPOINT, {
		method,
		cache: "no-store",
		...(action && {
			headers: { "Content-Type": "application/json" },
			body: JSON.stringify({ action }),
		}),
	});
	if (!response.ok) throw new Error(String(response.status));
	return response.json();
}

/** Si la web corre con el lanzador de Windows, devuelve un puente que usa las rutas locales. */
async function detectLauncherApi(): Promise<OpencutDesktopApi | null> {
	try {
		const state = await launcherRequest("GET");
		if (!state.launcher) return null;
	} catch {
		return null;
	}

	const listeners = new Set<(state: DesktopUpdateState) => void>();
	let timer: number | undefined;

	const emit = (state: LauncherState) => {
		const ui = toUiState(state);
		for (const listener of listeners) listener(ui);
		const busy = state.status === "checking" || state.status === "downloading";
		if (busy && timer === undefined) {
			timer = window.setInterval(async () => {
				try {
					emit(await launcherRequest("GET"));
				} catch {
					// El servidor puede estar reiniciándose.
				}
			}, 800);
		} else if (!busy && timer !== undefined) {
			window.clearInterval(timer);
			timer = undefined;
		}
	};

	return {
		getVersion: async () => (await launcherRequest("GET")).current ?? "",
		checkForUpdates: async () => {
			emit({ status: "checking" });
			emit(await launcherRequest("POST", "check"));
		},
		downloadUpdate: async () => {
			emit(await launcherRequest("POST", "download"));
		},
		installUpdate: () => {
			void launcherRequest("POST", "restart").catch(() => {});
			// El servidor se reinicia con la versión nueva: cuando vuelve a responder, se recarga la página.
			const started = Date.now();
			const wait = window.setInterval(async () => {
				if (Date.now() - started < 3000) return;
				try {
					const health = await fetch("/api/health", { cache: "no-store" });
					if (health.ok) {
						window.clearInterval(wait);
						window.location.reload();
					}
				} catch {
					// Aún reiniciando.
				}
			}, 800);
		},
		onUpdateState: (callback) => {
			listeners.add(callback);
			void launcherRequest("GET").then(emit).catch(() => {});
			return () => {
				listeners.delete(callback);
			};
		},
	};
}

export function UpdateButton() {
	const [api, setApi] = useState<OpencutDesktopApi | null>(null);
	const [version, setVersion] = useState("");
	const [state, setState] = useState<DesktopUpdateState>({ status: "idle" });

	useEffect(() => {
		let cancelled = false;
		let cleanup: (() => void) | undefined;
		const connect = async () => {
			// App con Electron (window.opencutDesktop) o instalación con lanzador (rutas locales).
			const desktop = window.opencutDesktop ?? (await detectLauncherApi());
			if (!desktop || cancelled) return;
			setApi(desktop);
			void desktop.getVersion().then(setVersion);
			cleanup = desktop.onUpdateState(setState);
			// Con el lanzador se busca una versión nueva al abrir, para avisar sin que el usuario pulse nada.
			if (!window.opencutDesktop) void desktop.checkForUpdates();
		};
		void connect();
		return () => {
			cancelled = true;
			cleanup?.();
		};
	}, []);

	if (!api) return null;

	const action = (() => {
		switch (state.status) {
			case "checking":
				return { label: "Buscando…", disabled: true, run: () => {} };
			case "available":
				return {
					label: `Actualizar a ${state.version ?? "la nueva versión"}`,
					disabled: false,
					run: () => void api.downloadUpdate(),
				};
			case "downloading":
				return {
					label: `Descargando ${Math.round(state.percent ?? 0)} %`,
					disabled: true,
					run: () => {},
				};
			case "ready":
				return {
					label: "Reiniciar para instalar",
					disabled: false,
					run: () => api.installUpdate(),
				};
			default:
				return {
					label: "Buscar actualizaciones",
					disabled: false,
					run: () => void api.checkForUpdates(),
				};
		}
	})();

	const hint =
		state.status === "none"
			? "Ya tienes la última versión"
			: state.status === "error"
				? (state.message ?? "No se pudo comprobar")
				: state.status === "available"
					? "Hay una versión nueva"
					: "";

	return (
		<div className="flex items-center gap-2">
			<button
				type="button"
				disabled={action.disabled}
				onClick={action.run}
				title={version ? `Versión instalada: ${version}` : undefined}
				className={`h-11 rounded-md border px-4 text-sm font-medium transition-colors disabled:opacity-60 ${
					state.status === "available" || state.status === "ready"
						? "bg-primary text-primary-foreground border-transparent"
						: "hover:bg-accent"
				}`}
			>
				{action.label}
			</button>
			{hint && <span className="text-muted-foreground hidden text-xs lg:block">{hint}</span>}
		</div>
	);
}
