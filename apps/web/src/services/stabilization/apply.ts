/**
 * Integración de la estabilización con el editor, sin tocar el renderer.
 *
 * Analiza el movimiento del clip, calcula la corrección por cuadro y la escribe
 * como keyframes de `transform.positionX/Y` en el propio elemento de video. El
 * renderer ya aplica esos transforms keyframeados, así que no hace falta
 * modificarlo.
 *
 * Solo toca la posición (NO la escala): el video suele estar sobre-escaneado al
 * ajustarse al canvas, y ese margen oculta el desplazamiento de corrección. No
 * escribimos escala porque el valor que muestra el panel (p. ej. 1.7) es el
 * auto-ajuste resuelto, no un param guardado, y sobreescribirlo achicaría el clip.
 *
 * Supuesto a verificar/afinar en vivo: la MAGNITUD de la corrección (el video se
 * ajusta por "cover", así que el mapeo px→canvas es aproximado) y la posición
 * base 0,0 con trimStart 0.
 */
import { mediaTimeFromSeconds, type MediaTime } from "@/wasm";
import { sampleVideoFrames } from "@/services/object-tracking/frames";
import { rgbaToGray } from "@/services/object-tracking/tracker";
import { computeStabilizationOffsets, estimateMotions } from "./stabilizer";

export interface KeyframeWriter {
	timeline: {
		upsertKeyframes(args: {
			keyframes: Array<{
				trackId: string;
				elementId: string;
				propertyPath: string;
				time: MediaTime;
				value: number;
				interpolation?: "linear" | "hold" | "bezier";
			}>;
		}): void;
	};
}

export interface ApplyStabilizationArgs {
	editor: KeyframeWriter;
	videoFile: File;
	canvasWidth: number;
	canvasHeight: number;
	trackId: string;
	elementId: string;
	/** Posición base actual del elemento (la corrección se suma a esta). */
	basePositionX?: number;
	basePositionY?: number;
	fps?: number;
	smoothingRadius?: number;
	onProgress?: ({ progress }: { progress: number }) => void;
}

export interface ApplyStabilizationResult {
	keyframeCount: number;
}

export async function applyStabilizationToVideo({
	editor,
	videoFile,
	canvasWidth,
	canvasHeight,
	trackId,
	elementId,
	basePositionX = 0,
	basePositionY = 0,
	fps = 8,
	smoothingRadius = 12,
	onProgress,
}: ApplyStabilizationArgs): Promise<ApplyStabilizationResult> {
	const { frames } = await sampleVideoFrames({
		file: videoFile,
		fps,
		onProgress: ({ progress }) => onProgress?.({ progress: progress * 0.6 }),
	});
	if (frames.length < 2) {
		return { keyframeCount: 0 };
	}

	const frameW = frames[0].width;
	const frameH = frames[0].height;
	const toCanvasX = canvasWidth / frameW;
	const toCanvasY = canvasHeight / frameH;

	const grayFrames = frames.map((f) =>
		rgbaToGray({ data: f.data, width: f.width, height: f.height }),
	);
	const motions = estimateMotions({ frames: grayFrames });
	const offsets = computeStabilizationOffsets({ motions, smoothingRadius });

	type KeyframeEntry = Parameters<
		KeyframeWriter["timeline"]["upsertKeyframes"]
	>[0]["keyframes"][number];
	const keyframes: KeyframeEntry[] = [];

	// Corrección de posición por cuadro (no se toca la escala).
	for (let i = 0; i < offsets.length; i++) {
		const time = mediaTimeFromSeconds({ seconds: frames[i].time });
		keyframes.push(
			{
				trackId,
				elementId,
				propertyPath: "transform.positionX",
				time,
				value: basePositionX + offsets[i].dx * toCanvasX,
				interpolation: "linear",
			},
			{
				trackId,
				elementId,
				propertyPath: "transform.positionY",
				time,
				value: basePositionY + offsets[i].dy * toCanvasY,
				interpolation: "linear",
			},
		);
	}

	editor.timeline.upsertKeyframes({ keyframes });
	onProgress?.({ progress: 100 });

	return { keyframeCount: keyframes.length };
}
