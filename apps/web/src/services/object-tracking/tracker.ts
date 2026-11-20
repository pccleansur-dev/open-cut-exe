/**
 * Núcleo de seguimiento de objetos por "template matching".
 *
 * Funciones puras (sin DOM) para poder testearlas: se toma un recuadro en el
 * primer frame como plantilla y se busca, en cada frame siguiente, la posición
 * que mejor coincide dentro de una ventana alrededor de la última posición
 * conocida (minimizando la suma de diferencias al cuadrado, SSD).
 *
 * La integración con el editor (elegir el objeto en el preview y escribir los
 * keyframes de posición de un elemento) se arma aparte, contra el editor real.
 */

export interface GrayFrame {
	data: Float32Array; // luma 0..255, longitud width*height
	width: number;
	height: number;
}

export interface Box {
	x: number;
	y: number;
	w: number;
	h: number;
}

export interface TrackedBox extends Box {
	/** Puntaje de coincidencia 0..1 (1 = calce perfecto). */
	score: number;
}

/** Convierte un frame RGBA a luma (escala de grises) 0..255. */
export function rgbaToGray({
	data,
	width,
	height,
}: {
	data: Uint8ClampedArray | Uint8Array;
	width: number;
	height: number;
}): GrayFrame {
	const gray = new Float32Array(width * height);
	for (let i = 0; i < width * height; i++) {
		const r = data[i * 4] ?? 0;
		const g = data[i * 4 + 1] ?? 0;
		const b = data[i * 4 + 2] ?? 0;
		gray[i] = 0.299 * r + 0.587 * g + 0.114 * b;
	}
	return { data: gray, width, height };
}

function extractTemplate({
	frame,
	box,
}: {
	frame: GrayFrame;
	box: Box;
}): GrayFrame {
	const w = Math.max(1, Math.round(box.w));
	const h = Math.max(1, Math.round(box.h));
	const x0 = Math.round(box.x);
	const y0 = Math.round(box.y);
	const data = new Float32Array(w * h);
	for (let y = 0; y < h; y++) {
		for (let x = 0; x < w; x++) {
			const sx = Math.min(frame.width - 1, Math.max(0, x0 + x));
			const sy = Math.min(frame.height - 1, Math.max(0, y0 + y));
			data[y * w + x] = frame.data[sy * frame.width + sx] ?? 0;
		}
	}
	return { data, width: w, height: h };
}

/**
 * Busca la plantilla dentro de una ventana centrada en (centerX, centerY) del
 * frame y devuelve la esquina superior izquierda del mejor calce y su puntaje.
 */
export function matchTemplate({
	template,
	frame,
	centerX,
	centerY,
	searchRadius,
}: {
	template: GrayFrame;
	frame: GrayFrame;
	centerX: number;
	centerY: number;
	searchRadius: number;
}): { x: number; y: number; score: number } {
	const startCenterX = Math.round(centerX);
	const startCenterY = Math.round(centerY);
	const originX = startCenterX - Math.floor(template.width / 2);
	const originY = startCenterY - Math.floor(template.height / 2);

	let bestX = originX;
	let bestY = originY;
	let bestSsd = Number.POSITIVE_INFINITY;

	const maxX = frame.width - template.width;
	const maxY = frame.height - template.height;

	for (let dy = -searchRadius; dy <= searchRadius; dy++) {
		for (let dx = -searchRadius; dx <= searchRadius; dx++) {
			const tx = originX + dx;
			const ty = originY + dy;
			if (tx < 0 || ty < 0 || tx > maxX || ty > maxY) continue;

			let ssd = 0;
			for (let y = 0; y < template.height; y++) {
				const frameRow = (ty + y) * frame.width + tx;
				const tplRow = y * template.width;
				for (let x = 0; x < template.width; x++) {
					const diff =
						(frame.data[frameRow + x] ?? 0) - (template.data[tplRow + x] ?? 0);
					ssd += diff * diff;
				}
			}

			if (ssd < bestSsd) {
				bestSsd = ssd;
				bestX = tx;
				bestY = ty;
			}
		}
	}

	// Normaliza el SSD a un puntaje 0..1 (255^2 es la diferencia máxima por píxel).
	const pixels = template.width * template.height;
	const maxSsd = pixels * 255 * 255;
	const score = maxSsd > 0 ? 1 - Math.min(1, bestSsd / maxSsd) : 1;

	return { x: bestX, y: bestY, score };
}

/**
 * Sigue el recuadro inicial a lo largo de los frames. Devuelve un recuadro por
 * frame (el primero es el inicial). La plantilla se toma del primer frame.
 */
export function trackRegion({
	frames,
	initialBox,
	searchRadius = 24,
}: {
	frames: GrayFrame[];
	initialBox: Box;
	searchRadius?: number;
}): TrackedBox[] {
	if (frames.length === 0) return [];

	const template = extractTemplate({ frame: frames[0], box: initialBox });
	const w = template.width;
	const h = template.height;

	const result: TrackedBox[] = [
		{ x: Math.round(initialBox.x), y: Math.round(initialBox.y), w, h, score: 1 },
	];

	let prevCenterX = initialBox.x + w / 2;
	let prevCenterY = initialBox.y + h / 2;

	for (let i = 1; i < frames.length; i++) {
		const match = matchTemplate({
			template,
			frame: frames[i],
			centerX: prevCenterX,
			centerY: prevCenterY,
			searchRadius,
		});
		result.push({ x: match.x, y: match.y, w, h, score: match.score });
		prevCenterX = match.x + w / 2;
		prevCenterY = match.y + h / 2;
	}

	return result;
}
