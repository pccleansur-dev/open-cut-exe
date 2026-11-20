/**
 * Integración del seguimiento de objetos con el editor.
 *
 * Toma un clip de video y una "semilla" (la posición y el tamaño del recuadro a
 * seguir, en unidades de posición del canvas centradas en 0), sigue el objeto a
 * lo largo del clip y escribe keyframes de `transform.positionX/Y` en el
 * elemento indicado (texto/sticker) para que lo acompañe.
 *
 * Supuesto de mapeo (documentado y a verificar en vivo): el clip de video ocupa
 * todo el canvas. La posición del canvas usa píxeles con 0,0 en el centro
 * (igual que las transiciones, que se desplazan ±canvasWidth para salir de
 * cuadro). El tiempo de cada keyframe es local al elemento (empieza en 0 salvo
 * timeOffsetSeconds).
 */
import { mediaTimeFromSeconds, type MediaTime } from "@/wasm";
import { sampleVideoFrames } from "./frames";
import { rgbaToGray, trackRegion } from "./tracker";

/** Mínimo del editor que necesitamos: escribir keyframes. */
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

export interface ApplyTrackingArgs {
	editor: KeyframeWriter;
	/** Clip de video a analizar. */
	videoFile: File;
	/** Tamaño del canvas del proyecto (px). */
	canvasWidth: number;
	canvasHeight: number;
	/** Semilla: centro del objeto en posición de canvas (0,0 = centro). */
	seedCanvasX: number;
	seedCanvasY: number;
	/** Tamaño del recuadro a seguir, en px de canvas. */
	boxSize: number;
	/** Elemento (texto/sticker) que seguirá al objeto. */
	trackId: string;
	elementId: string;
	/** Desfase entre el inicio del elemento y el del clip (segundos). */
	timeOffsetSeconds?: number;
	/** Cadencia de muestreo. */
	fps?: number;
	onProgress?: ({ progress }: { progress: number }) => void;
}

export interface ApplyTrackingResult {
	keyframeCount: number;
	frameCount: number;
}

export async function applyTrackingToElement({
	editor,
	videoFile,
	canvasWidth,
	canvasHeight,
	seedCanvasX,
	seedCanvasY,
	boxSize,
	trackId,
	elementId,
	timeOffsetSeconds = 0,
	fps = 8,
	onProgress,
}: ApplyTrackingArgs): Promise<ApplyTrackingResult> {
	const { frames } = await sampleVideoFrames({
		file: videoFile,
		fps,
		onProgress: ({ progress }) => onProgress?.({ progress: progress * 0.6 }),
	});
	if (frames.length === 0) {
		return { keyframeCount: 0, frameCount: 0 };
	}

	const frameW = frames[0].width;
	const frameH = frames[0].height;

	// canvas (centrado en 0) -> px del frame muestreado.
	const canvasToFrameX = frameW / canvasWidth;
	const canvasToFrameY = frameH / canvasHeight;
	const seedFrameCenterX = (seedCanvasX + canvasWidth / 2) * canvasToFrameX;
	const seedFrameCenterY = (seedCanvasY + canvasHeight / 2) * canvasToFrameY;
	const boxW = Math.max(8, boxSize * canvasToFrameX);
	const boxH = Math.max(8, boxSize * canvasToFrameY);

	const grayFrames = frames.map((f) =>
		rgbaToGray({ data: f.data, width: f.width, height: f.height }),
	);

	const tracked = trackRegion({
		frames: grayFrames,
		initialBox: {
			x: seedFrameCenterX - boxW / 2,
			y: seedFrameCenterY - boxH / 2,
			w: boxW,
			h: boxH,
		},
	});

	// px del frame -> posición de canvas (centrada en 0).
	const frameToCanvasX = canvasWidth / frameW;
	const frameToCanvasY = canvasHeight / frameH;

	type KeyframeEntry = Parameters<
		KeyframeWriter["timeline"]["upsertKeyframes"]
	>[0]["keyframes"][number];
	const keyframes: KeyframeEntry[] = [];

	for (let i = 0; i < tracked.length; i++) {
		const box = tracked[i];
		const centerFrameX = box.x + box.w / 2;
		const centerFrameY = box.y + box.h / 2;
		const positionX = centerFrameX * frameToCanvasX - canvasWidth / 2;
		const positionY = centerFrameY * frameToCanvasY - canvasHeight / 2;
		const time = mediaTimeFromSeconds({
			seconds: frames[i].time + timeOffsetSeconds,
		});

		keyframes.push(
			{
				trackId,
				elementId,
				propertyPath: "transform.positionX",
				time,
				value: positionX,
				interpolation: "linear",
			},
			{
				trackId,
				elementId,
				propertyPath: "transform.positionY",
				time,
				value: positionY,
				interpolation: "linear",
			},
		);
	}

	editor.timeline.upsertKeyframes({ keyframes });
	onProgress?.({ progress: 100 });

	return { keyframeCount: keyframes.length, frameCount: tracked.length };
}
