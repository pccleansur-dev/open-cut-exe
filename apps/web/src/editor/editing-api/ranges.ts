/** Cálculos puros sobre tramos de tiempo (en segundos). */
export type Range = { fromSeconds: number; toSeconds: number };

const WINDOW_SECONDS = 0.05;

/**
 * Tramos sin voz ni sonido. El umbral se mide contra el volumen alto del propio audio,
 * para que sirva tanto con una grabación baja como con una fuerte.
 */
export function findSilences({
	samples,
	sampleRate,
	minSeconds = 0.6,
	marginSeconds = 0.1,
}: {
	samples: Float32Array;
	sampleRate: number;
	minSeconds?: number;
	/** Aire que se deja a cada lado para no cortar el final o principio de una palabra. */
	marginSeconds?: number;
}): Range[] {
	const size = Math.max(1, Math.round(sampleRate * WINDOW_SECONDS));
	const levels: number[] = [];
	for (let start = 0; start < samples.length; start += size) {
		const end = Math.min(samples.length, start + size);
		let sum = 0;
		for (let i = start; i < end; i++) sum += samples[i] * samples[i];
		levels.push(Math.sqrt(sum / (end - start)));
	}
	if (levels.length === 0) return [];

	const sorted = [...levels].sort((a, b) => a - b);
	const loud = sorted[Math.floor(sorted.length * 0.95)];
	const threshold = Math.max(loud * 0.08, 0.002);
	const total = samples.length / sampleRate;
	const found: Range[] = [];
	let first = -1;
	for (let i = 0; i <= levels.length; i++) {
		const isQuiet = i < levels.length && levels[i] < threshold;
		if (isQuiet) {
			if (first < 0) first = i;
			continue;
		}
		if (first < 0) continue;
		const from = (first * size) / sampleRate;
		const to = Math.min(total, (i * size) / sampleRate);
		first = -1;
		if (to - from < minSeconds) continue;
		// Al principio y al final del audio no hay palabra que proteger.
		const fromSeconds = round(from === 0 ? 0 : from + marginSeconds);
		const toSeconds = round(to >= total ? total : to - marginSeconds);
		if (toSeconds > fromSeconds) found.push({ fromSeconds, toSeconds });
	}
	return found;
}

function round(value: number) {
	return Math.round(value * 100) / 100;
}

/** Ordena, une los que se pisan y deja los tramos del último al primero. */
export function mergeRanges(ranges: Range[]): Range[] {
	const merged: Range[] = [];
	for (const range of [...ranges].sort((a, b) => a.fromSeconds - b.fromSeconds)) {
		if (range.toSeconds <= range.fromSeconds) {
			throw new Error("Each range needs toSeconds greater than fromSeconds");
		}
		const last = merged.at(-1);
		if (last && range.fromSeconds <= last.toSeconds) {
			last.toSeconds = Math.max(last.toSeconds, range.toSeconds);
		} else {
			merged.push({ ...range });
		}
	}
	return merged.reverse();
}
