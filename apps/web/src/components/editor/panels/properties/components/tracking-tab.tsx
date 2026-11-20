"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useEditor } from "@/editor/use-editor";
import { mediaTimeToSeconds } from "@/wasm";
import type { VideoElement, VisualElement } from "@/timeline";

/**
 * Tab "Seguir": hace que el elemento (texto/sticker/imagen/gráfico) siga a un
 * objeto en el clip de video principal que está debajo en ese momento.
 * El usuario coloca el elemento sobre el objeto al inicio y toca "Seguir objeto";
 * se analizan los frames del video y se escriben keyframes de posición.
 */
export function TrackingTab({
	element,
	trackId,
}: {
	element: VisualElement;
	trackId: string;
}) {
	const editor = useEditor();
	const scene = useEditor((e) => e.scenes.getActiveSceneOrNull());
	const [isRunning, setIsRunning] = useState(false);

	const overlayStartSec = mediaTimeToSeconds({ time: element.startTime });
	const mainElements = scene?.tracks.main.elements ?? [];
	const video = mainElements.find((candidate): candidate is VideoElement => {
		if (candidate.type !== "video") return false;
		const start = mediaTimeToSeconds({ time: candidate.startTime });
		const dur = mediaTimeToSeconds({ time: candidate.duration });
		return overlayStartSec >= start && overlayStartSec < start + dur;
	});

	const run = async () => {
		if (!video) {
			toast.error("No hay un clip de video debajo de este elemento");
			return;
		}
		const asset = editor.media
			.getAssets()
			.find((a) => a.id === video.mediaId);
		if (!asset?.file) {
			toast.error("No se encontró el archivo del video");
			return;
		}

		const canvas = editor.project.getActive().settings.canvasSize;
		const posX = Number(element.params["transform.positionX"] ?? 0);
		const posY = Number(element.params["transform.positionY"] ?? 0);
		const boxSize = Math.round(Math.min(canvas.width, canvas.height) * 0.25);
		const timeOffsetSeconds =
			mediaTimeToSeconds({ time: video.startTime }) - overlayStartSec;

		const toastId = toast.loading("Preparando el seguimiento...");
		setIsRunning(true);
		try {
			const { applyTrackingToElement } = await import(
				"@/services/object-tracking/apply"
			);
			const { keyframeCount } = await applyTrackingToElement({
				editor,
				videoFile: asset.file,
				canvasWidth: canvas.width,
				canvasHeight: canvas.height,
				seedCanvasX: posX,
				seedCanvasY: posY,
				boxSize,
				trackId,
				elementId: element.id,
				timeOffsetSeconds,
				fps: 8,
				onProgress: ({ progress }) =>
					toast.loading(`Analizando el video... ${Math.round(progress)}%`, {
						id: toastId,
					}),
			});
			if (keyframeCount === 0) {
				toast.error("No se pudo analizar el video", { id: toastId });
			} else {
				toast.success(`Seguimiento listo (${keyframeCount / 2} puntos)`, {
					id: toastId,
				});
			}
		} catch (error) {
			toast.error("No se pudo seguir el objeto", {
				id: toastId,
				description: error instanceof Error ? error.message : undefined,
			});
		} finally {
			setIsRunning(false);
		}
	};

	return (
		<div className="flex flex-col gap-3 p-3">
			<p className="text-muted-foreground text-sm">
				Colocá este elemento sobre el objeto que querés seguir (al comienzo de
				su aparición) y tocá <strong>Seguir objeto</strong>. Se crean keyframes
				de posición para que lo acompañe a lo largo del clip.
			</p>
			{video ? null : (
				<p className="text-destructive text-xs">
					No hay un clip de video debajo de este elemento.
				</p>
			)}
			<Button onClick={run} disabled={isRunning || !video} size="sm">
				{isRunning ? "Analizando..." : "Seguir objeto"}
			</Button>
		</div>
	);
}
