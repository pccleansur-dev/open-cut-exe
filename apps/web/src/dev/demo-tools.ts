/**
 * SOLO DESARROLLO. Expone en `window.__ocDemo` funciones para montar a mano
 * un proyecto de demostración con las herramientas nuevas (transiciones,
 * efectos rápidos, looks, plantillas de texto). Se puede borrar sin afectar al editor.
 */
import type { EditorCore } from "@/core";
import type { TimelineElement } from "@/timeline";
import { applyQuickEffect } from "@/effects/quick-effects";
import { getExportProfile, resolveProfileVideo } from "@/export/profiles";
import { storageService } from "@/services/storage/service";
import { runAutoBackup } from "@/services/storage/auto-backup";
import {
	exportProjectBackup,
	importProjectBackup,
} from "@/services/storage/project-backup";
import { applyTransition } from "@/transitions/apply";
import { TEXT_TEMPLATES, insertTextTemplate } from "@/text/templates";
import { buildEffectElement, buildTextElement } from "@/timeline/element-utils";
import { TICKS_PER_SECOND, roundMediaTime } from "@/wasm";

const ticks = (seconds: number) => roundMediaTime({ time: seconds * TICKS_PER_SECOND });

export function installDemoTools(editor: EditorCore) {
	const api = {
		clips() {
			return editor.scenes
				.getActiveScene()
				.tracks.main.elements.map((element) => ({
					id: element.id,
					name: element.name,
					start: element.startTime / TICKS_PER_SECOND,
					duration: element.duration / TICKS_PER_SECOND,
				}));
		},
		/** Exporta el proyecto a MP4 y envía el archivo (POST) a `url`. No bloquea: se consulta con exportStatus(). */
		exportStart(
			url: string,
			quality: "low" | "medium" | "high" | "very_high" = "very_high",
			profileId?: string,
			fps60 = false,
		) {
			const state: Record<string, unknown> = { status: "running" };
			(window as unknown as { __ocExport: typeof state }).__ocExport = state;
			editor.playback.pause();
			const { fps } = editor.project.getActive().settings;
			const profile = profileId ? getExportProfile(profileId) : undefined;
			const video = profile
				? resolveProfileVideo({ profile, fps: fps60 ? 60 : 30 })
				: null;
			const options = profile && video
				? {
						format: "mp4" as const,
						quality: "high" as const,
						fps: { numerator: Math.round(video.fps), denominator: 1 },
						includeAudio: true,
						videoBitrate: Math.round(video.videoBitrateMbps * 1_000_000),
						audioBitrate: profile.audioBitrateKbps * 1000,
						audioSampleRate: profile.audioSampleRate,
						keyFrameInterval: profile.keyFrameIntervalSeconds,
					}
				: { format: "mp4" as const, quality, fps, includeAudio: true };
			editor.project
				.export({ options })
				.then(async (result) => {
					if (!result.success || !result.buffer) {
						Object.assign(state, { status: "error", error: result.error ?? "sin archivo" });
						return;
					}
					const response = await fetch(url, { method: "POST", body: result.buffer });
					Object.assign(state, {
						status: response.ok ? "done" : "error",
						bytes: result.buffer.byteLength,
						post: response.status,
					});
				})
				.catch((error: unknown) => {
					Object.assign(state, { status: "error", error: String(error) });
				});
		},
		exportStatus() {
			const state = (window as unknown as { __ocExport?: Record<string, unknown> }).__ocExport;
			return { ...state, progress: editor.project.getExportState().progress };
		},
		/** Prueba de respaldo: exporta el proyecto activo, lo importa como copia, verifica y borra la copia. */
		async backupRoundTrip() {
			const projectId = editor.project.getActive().metadata.id;
			const { blob, mediaCount } = await exportProjectBackup({ projectId });
			const file = new File([blob], "test.opencutproject");
			const imported = await importProjectBackup({ file });
			const copy = await storageService.loadProject({ id: imported.projectId });
			const copyMedia = await storageService.loadAllMediaAssets({ projectId: imported.projectId });
			const sizesMatch = copyMedia.every((asset) => asset.file.size > 0);
			const summary = {
				bytes: blob.size,
				mediaOriginal: mediaCount,
				mediaCopia: copyMedia.length,
				tamanosOk: sizesMatch,
				nombreCopia: imported.name,
				renombrado: imported.renamed,
				clipsPrincipal: copy?.project.scenes[0].tracks.main.elements.length,
				pistasSuperpuestas: copy?.project.scenes[0].tracks.overlay.length,
			};
			await storageService.deleteProjectMedia({ projectId: imported.projectId });
			await storageService.deleteProject({ id: imported.projectId });
			return summary;
		},
		/** Cambia parámetros de estilo de los textos cuyo contenido coincide. Devuelve cuántos cambió. */
		textStyle(content: string, patch: Record<string, string | number | boolean>) {
			const updates = editor.scenes
				.getActiveScene()
				.tracks.overlay.flatMap((track) =>
					track.elements
						.filter((element) => element.type === "text" && element.params.content === content)
						.map((element) => ({
							trackId: track.id,
							elementId: element.id,
							patch: { params: patch } as Partial<TimelineElement>,
						})),
				);
			editor.timeline.updateElements({ updates });
			return updates.length;
		},
		/** Cambia parámetros de los elementos superpuestos (texto o efecto) con ese nombre. Devuelve cuántos cambió. */
		elementParams(name: string, patch: Record<string, string | number | boolean>) {
			const updates = editor.scenes
				.getActiveScene()
				.tracks.overlay.flatMap((track) =>
					track.elements
						.filter((element) => element.name === name)
						.map((element) => ({
							trackId: track.id,
							elementId: element.id,
							patch: { params: patch } as Partial<TimelineElement>,
						})),
				);
			editor.timeline.updateElements({ updates });
			return updates.length;
		},
		/** Prueba del respaldo automático usando una carpeta interna del navegador (OPFS) como destino. */
		async autoBackupTest() {
			const root = await navigator.storage.getDirectory();
			const folder = await root.getDirectoryHandle("test-auto-backup", { create: true });
			try {
				const first = await runAutoBackup({ editor, force: true, folder });
				const second = await runAutoBackup({ editor, folder }); // sin cambios: debe omitirse
				const files: Array<{ name: string; bytes: number }> = [];
				for await (const [name, handle] of (folder as unknown as {
					entries(): AsyncIterable<[string, FileSystemFileHandle]>;
				}).entries()) {
					files.push({ name, bytes: (await handle.getFile()).size });
				}
				return { first, second, files };
			} finally {
				await root.removeEntry("test-auto-backup", { recursive: true });
			}
		},
		/** Deshace los últimos `steps` comandos del historial. */
		undo(steps = 1) {
			for (let i = 0; i < steps; i++) editor.command.undo();
		},
		/** Foto serializada de las pistas actuales (para comparar antes/después de una prueba). */
		snapshot() {
			return JSON.stringify(editor.scenes.getActiveScene().tracks);
		},
		/** Salta a un segundo exacto de la línea de tiempo (para revisar el resultado). */
		seek(seconds: number) {
			editor.playback.pause();
			editor.playback.seek({ time: ticks(seconds) });
		},
		select(elementId: string) {
			const main = editor.scenes.getActiveScene().tracks.main;
			editor.selection.setSelectedElements({
				elements: [{ trackId: main.id, elementId }],
			});
		},
		clearOverlay() {
			const refs = editor.scenes
				.getActiveScene()
				.tracks.overlay.flatMap((track) =>
					track.elements.map((element) => ({ trackId: track.id, elementId: element.id })),
				);
			if (refs.length > 0) editor.timeline.deleteElements({ elements: refs });
			return refs.length;
		},
		look(effectType: string, start: number, duration: number, name?: string) {
			const element = buildEffectElement({
				effectType,
				startTime: ticks(start),
				duration: ticks(duration),
			});
			editor.timeline.insertElement({
				element: { ...element, ...(name && { name }) },
				placement: { mode: "auto", trackType: "effect" },
			});
		},
		quick(clipId: string, effectId: string, intensity = 1, bpm = 140) {
			api.select(clipId);
			return applyQuickEffect({ editor, effectId, intensity, bpm });
		},
		transition(
			clipId: string,
			transitionId: string,
			seconds = 0.6,
			where: "start" | "end" = "start",
		) {
			api.select(clipId);
			return applyTransition({ editor, transitionId, durationSeconds: seconds, where });
		},
		template(templateId: string, start: number, duration: number, content: string) {
			const template = TEXT_TEMPLATES.find((candidate) => candidate.id === templateId);
			if (!template) throw new Error(`Plantilla desconocida: ${templateId}`);
			insertTextTemplate({
				editor,
				template,
				startSeconds: start,
				durationSeconds: duration,
				content,
			});
		},
		/** Rótulo pequeño que dice qué herramienta se está usando. */
		label(text: string, start: number, duration: number, y: number, color = "#ffffff", background = "#000000") {
			const { canvasSize } = editor.project.getActive().settings;
			const element = buildTextElement({
				raw: {
					name: text,
					duration: ticks(duration),
					params: {
						content: text,
						fontFamily: "Arial",
						fontWeight: "bold",
						fontSize: 2.1,
						color,
						"background.enabled": true,
						"background.color": background,
						"background.paddingX": 22,
						"background.paddingY": 12,
						"transform.positionY": Math.round(y * canvasSize.height),
					} as never,
				},
				startTime: ticks(start),
			});
			editor.timeline.insertElement({ element, placement: { mode: "auto" } });
		},
	};
	(window as unknown as { __ocDemo: typeof api }).__ocDemo = api;
}
