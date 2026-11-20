"use client";

import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { useEditor } from "@/editor/use-editor";
import {
	AUTO_BACKUP_EVENT,
	isFolderPickerSupported,
	loadBackupFolder,
	pickBackupFolder,
	queryFolderPermission,
	requestFolderPermission,
	runAutoBackup,
	setBackupFolder,
} from "../auto-backup";

type FolderState =
	| { kind: "none" }
	| { kind: "needs-permission"; name: string }
	| { kind: "ready"; name: string };

/** Sección del cuadro de exportación: elegir la carpeta del respaldo automático. */
export function AutoBackupSection() {
	const editor = useEditor();
	const [state, setState] = useState<FolderState>({ kind: "none" });
	const [lastAt, setLastAt] = useState<number | null>(null);
	const [busy, setBusy] = useState(false);
	const supported = isFolderPickerSupported();

	const refresh = useCallback(async () => {
		const folder = await loadBackupFolder();
		if (!folder) {
			setState({ kind: "none" });
			return;
		}
		const permission = await queryFolderPermission(folder).catch(() => "denied");
		setState(
			permission === "granted"
				? { kind: "ready", name: folder.name }
				: { kind: "needs-permission", name: folder.name },
		);
	}, []);

	useEffect(() => {
		void refresh();
		const onBackup = (event: Event) =>
			setLastAt((event as CustomEvent<{ at: number }>).detail.at);
		window.addEventListener(AUTO_BACKUP_EVENT, onBackup);
		return () => window.removeEventListener(AUTO_BACKUP_EVENT, onBackup);
	}, [refresh]);

	const guard = async (action: () => Promise<void>) => {
		setBusy(true);
		try {
			await action();
		} catch (error) {
			// Cancelar el selector de carpetas no es un error que haya que mostrar.
			if (!(error instanceof DOMException && error.name === "AbortError")) {
				toast.error(error instanceof Error ? error.message : "No se pudo completar la acción");
			}
		} finally {
			setBusy(false);
			void refresh();
		}
	};

	const pick = () =>
		guard(async () => {
			const folder = await pickBackupFolder();
			toast.success(`Carpeta de respaldo: ${folder.name}`);
			const result = await runAutoBackup({ editor, force: true, folder });
			if (result.status === "saved") toast.success("Primer respaldo guardado");
		});

	const allow = () =>
		guard(async () => {
			const folder = await loadBackupFolder();
			if (folder && (await requestFolderPermission(folder))) toast.success("Acceso concedido");
		});

	const backupNow = () =>
		guard(async () => {
			const result = await runAutoBackup({ editor, force: true });
			if (result.status === "saved") toast.success(`Respaldo guardado: ${result.fileName}`);
			else toast.error("No se pudo guardar el respaldo");
		});

	const remove = () =>
		guard(async () => {
			await setBackupFolder(null);
			toast.success("Respaldo automático desactivado");
		});

	if (!supported) {
		return (
			<p className="text-muted-foreground px-3 text-xs">
				El respaldo automático a una carpeta necesita Chrome o Edge.
			</p>
		);
	}

	const button =
		"bg-background hover:bg-accent rounded-md border px-2 py-1.5 text-xs disabled:opacity-60";

	return (
		<div className="bg-accent/40 mx-3 flex flex-col gap-2 rounded-md p-2 text-xs">
			<span className="text-muted-foreground">
				Respaldo automático (cada 5 min si hay cambios)
			</span>
			{state.kind === "none" && (
				<button type="button" disabled={busy} onClick={pick} className={button}>
					Elegir carpeta del disco
				</button>
			)}
			{state.kind === "needs-permission" && (
				<>
					<span>
						Carpeta: <b>{state.name}</b>. Falta darle permiso otra vez en esta sesión.
					</span>
					<button type="button" disabled={busy} onClick={allow} className={button}>
						Permitir acceso
					</button>
				</>
			)}
			{state.kind === "ready" && (
				<>
					<span>
						Carpeta: <b>{state.name}</b>
						{lastAt ? ` · último respaldo ${new Date(lastAt).toLocaleTimeString()}` : ""}
					</span>
					<div className="grid grid-cols-3 gap-2">
						<button type="button" disabled={busy} onClick={backupNow} className={button}>
							Respaldar ahora
						</button>
						<button type="button" disabled={busy} onClick={pick} className={button}>
							Cambiar
						</button>
						<button type="button" disabled={busy} onClick={remove} className={button}>
							Quitar
						</button>
					</div>
				</>
			)}
		</div>
	);
}
