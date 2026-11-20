"use client";

import { useEffect } from "react";
import { useEditor } from "@/editor/use-editor";
import { AUTO_BACKUP_INTERVAL_MS, runAutoBackup } from "./auto-backup";

/** Lanza el respaldo automático cada pocos minutos mientras el editor está abierto. */
export function useAutoBackup(): void {
	const editor = useEditor();

	useEffect(() => {
		const tick = () => {
			runAutoBackup({ editor }).catch((error) => {
				console.warn("Auto-backup failed:", error);
			});
		};
		const id = window.setInterval(tick, AUTO_BACKUP_INTERVAL_MS);
		return () => window.clearInterval(id);
	}, [editor]);
}
