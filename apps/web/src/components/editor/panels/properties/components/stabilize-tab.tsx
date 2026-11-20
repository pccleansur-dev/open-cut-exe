"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useEditor } from "@/editor/use-editor";
import type { VideoElement } from "@/timeline";

/**
 * Tab "Estabilizar": analiza el temblor del clip de video y escribe keyframes de
 * posición (más un zoom) en el propio elemento para compensarlo. No modifica el
 * renderer; reutiliza el sistema de transforms keyframeados.
 */
export function StabilizeTab({
	element,
	trackId,
}: {
	element: VideoElement;
	trackId: string;
}) {
	const editor = useEditor();
	const [isRunning, setIsRunning] = useState(false);

	const run = async () => {
		const asset = editor.media
			.getAssets()
			.find((a) => a.id === element.mediaId);
		if (!asset?.file) {
			toast.error("No se encontró el archivo del video");
			return;
		}

		const canvas = editor.project.getActive().settings.canvasSize;
		const basePositionX = Number(element.params["transform.positionX"] ?? 0);
		const basePositionY = Number(element.params["transform.positionY"] ?? 0);
		const toastId = toast.loading("Analizando el movimiento...");
		setIsRunning(true);
		try {
			const { applyStabilizationToVideo } = await import(
				"@/services/stabilization/apply"
			);
			const { keyframeCount } = await applyStabilizationToVideo({
				editor,
				videoFile: asset.file,
				canvasWidth: canvas.width,
				canvasHeight: canvas.height,
				trackId,
				elementId: element.id,
				basePositionX,
				basePositionY,
				fps: 8,
				onProgress: ({ progress }) =>
					toast.loading(`Analizando el movimiento... ${Math.round(progress)}%`, {
						id: toastId,
					}),
			});
			if (keyframeCount === 0) {
				toast.error("No se pudo analizar el video", { id: toastId });
			} else {
				toast.success("Estabilización aplicada", { id: toastId });
			}
		} catch (error) {
			toast.error("No se pudo estabilizar", {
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
				Analiza el temblor del clip y lo compensa desplazando el video.
				Tocá <strong>Estabilizar</strong>. Podés deshacerlo con Ctrl+Z.
			</p>
			<Button onClick={run} disabled={isRunning} size="sm">
				{isRunning ? "Analizando..." : "Estabilizar"}
			</Button>
		</div>
	);
}
