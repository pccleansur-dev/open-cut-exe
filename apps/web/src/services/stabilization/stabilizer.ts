/**
 * Núcleo de estabilización de video.
 *
 * Funciones puras (sin DOM) para poder testearlas:
 *  1. estimateTranslation: estima el desplazamiento (dx, dy) entre dos frames
 *     buscando un parche central de uno dentro del otro (reutiliza matchTemplate
 *     del tracker).
 *  2. computeStabilizationOffsets: integra los desplazamientos en una
 *     trayectoria, la suaviza con una media móvil y devuelve, por frame, el
 *     desplazamiento que hay que aplicar para pegar la imagen a la trayectoria
 *     suave (cancela el temblor).
 *
 * La aplicación en el renderer (desplazar/recortar cada frame con un margen de
 * zoom para no mostrar bordes negros) se arma aparte, contra el editor real.
 */
import { matchTemplate, type GrayFrame } from "../object-tracking/tracker";

export interface Offset {
	dx: number;
	dy: number;
}

function cropGray({
	frame,
	x,
	y,
	w,
	h,
}: {
	frame: GrayFrame;
	x: number;
	y: number;
	w: number;
	h: number;
}): GrayFrame {
	const data = new Float32Array(w * h);
	for (let j = 0; j < h; j++) {
		for (let i = 0; i < w; i++) {
			const sx = Math.min(frame.width - 1, Math.max(0, x + i));
			const sy = Math.min(frame.height - 1, Math.max(0, y + j));
			data[j * w + i] = frame.data[sy * frame.width + sx] ?? 0;
		}
	}
	return { data, width: w, height: h };
}

/** Estima cuánto se movió el contenido de `prev` a `cur` (en píxeles). */
export function estimateTranslation({
	prev,
	cur,
	searchRadius = 24,
	patchFraction = 0.6,
}: {
	prev: GrayFrame;
	cur: GrayFrame;
	searchRadius?: number;
	patchFraction?: number;
}): Offset & { score: number } {
	const w = Math.max(1, Math.round(prev.width * patchFraction));
	const h = Math.max(1, Math.round(prev.height * patchFraction));
	const px = Math.floor((prev.width - w) / 2);
	const py = Math.floor((prev.height - h) / 2);

	const template = cropGray({ frame: prev, x: px, y: py, w, h });
	const match = matchTemplate({
		template,
		frame: cur,
		centerX: px + w / 2,
		centerY: py + h / 2,
		searchRadius,
	});

	return { dx: match.x - px, dy: match.y - py, score: match.score };
}

/** Estima el movimiento frame a frame (el primero es {0,0}). */
export function estimateMotions({
	frames,
	searchRadius = 24,
	patchFraction = 0.6,
}: {
	frames: GrayFrame[];
	searchRadius?: number;
	patchFraction?: number;
}): Offset[] {
	const motions: Offset[] = [{ dx: 0, dy: 0 }];
	for (let i = 1; i < frames.length; i++) {
		const { dx, dy } = estimateTranslation({
			prev: frames[i - 1],
			cur: frames[i],
			searchRadius,
			patchFraction,
		});
		motions.push({ dx, dy });
	}
	return motions;
}

/**
 * A partir de los movimientos por frame, calcula el desplazamiento de
 * corrección por frame para estabilizar (media móvil sobre la trayectoria
 * acumulada). Aplicar `offset[i]` a cada frame lo pega a la trayectoria suave.
 */
export function computeStabilizationOffsets({
	motions,
	smoothingRadius = 8,
}: {
	motions: Offset[];
	smoothingRadius?: number;
}): Offset[] {
	const n = motions.length;
	if (n === 0) return [];

	// Trayectoria acumulada.
	const trajX = new Array<number>(n);
	const trajY = new Array<number>(n);
	let accX = 0;
	let accY = 0;
	for (let i = 0; i < n; i++) {
		accX += motions[i].dx;
		accY += motions[i].dy;
		trajX[i] = accX;
		trajY[i] = accY;
	}

	// Media móvil (ventana recortada en los extremos) = trayectoria suave.
	const offsets: Offset[] = [];
	for (let i = 0; i < n; i++) {
		const from = Math.max(0, i - smoothingRadius);
		const to = Math.min(n - 1, i + smoothingRadius);
		let sumX = 0;
		let sumY = 0;
		for (let j = from; j <= to; j++) {
			sumX += trajX[j];
			sumY += trajY[j];
		}
		const count = to - from + 1;
		const smoothX = sumX / count;
		const smoothY = sumY / count;
		offsets.push({ dx: smoothX - trajX[i], dy: smoothY - trajY[i] });
	}

	return offsets;
}
