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

export function UpdateButton() {
	const [api, setApi] = useState<OpencutDesktopApi | null>(null);
	const [version, setVersion] = useState("");
	const [state, setState] = useState<DesktopUpdateState>({ status: "idle" });

	useEffect(() => {
		const desktop = window.opencutDesktop;
		if (!desktop) return;
		setApi(desktop);
		void desktop.getVersion().then(setVersion);
		return desktop.onUpdateState(setState);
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
