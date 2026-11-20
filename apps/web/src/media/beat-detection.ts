/**
 * Detección de ritmo (BPM y golpes) a partir de un archivo de audio.
 * Método: envolvente de energía por tramos, sus aumentos bruscos (onsets) y
 * autocorrelación para hallar el tempo. Pensado para música con pulso marcado.
 */

const HOP = 512;
const FRAME = 1024;
const MIN_BPM = 70;
const MAX_BPM = 180;

export interface BeatAnalysis {
	bpm: number;
	/** Segundos en los que cae cada golpe. */
	beats: number[];
	/** 0 a 1: cuánto se parece la señal a un pulso regular. */
	confidence: number;
}

async function decodeToMono(file: File): Promise<{ samples: Float32Array; sampleRate: number }> {
	const context = new AudioContext();
	try {
		const buffer = await context.decodeAudioData(await file.arrayBuffer());
		const mono = new Float32Array(buffer.length);
		for (let channel = 0; channel < buffer.numberOfChannels; channel++) {
			const data = buffer.getChannelData(channel);
			for (let i = 0; i < data.length; i++) mono[i] += data[i] / buffer.numberOfChannels;
		}
		return { samples: mono, sampleRate: buffer.sampleRate };
	} finally {
		void context.close();
	}
}

function onsetEnvelope(samples: Float32Array): Float32Array {
	const frames = Math.max(0, Math.floor((samples.length - FRAME) / HOP));
	const energy = new Float32Array(frames);
	for (let f = 0; f < frames; f++) {
		let sum = 0;
		const start = f * HOP;
		for (let i = 0; i < FRAME; i++) sum += samples[start + i] * samples[start + i];
		energy[f] = Math.sqrt(sum / FRAME);
	}
	const onsets = new Float32Array(frames);
	let max = 0;
	for (let f = 1; f < frames; f++) {
		onsets[f] = Math.max(0, energy[f] - energy[f - 1]);
		if (onsets[f] > max) max = onsets[f];
	}
	if (max > 0) for (let f = 0; f < frames; f++) onsets[f] /= max;
	return onsets;
}

export async function analyzeBeats(file: File): Promise<BeatAnalysis> {
	const { samples, sampleRate } = await decodeToMono(file);
	const onsets = onsetEnvelope(samples);
	if (onsets.length < 64) throw new Error("El audio es demasiado corto para detectar el ritmo");

	const framesPerSecond = sampleRate / HOP;
	const minLag = Math.floor((framesPerSecond * 60) / MAX_BPM);
	const maxLag = Math.ceil((framesPerSecond * 60) / MIN_BPM);

	let bestLag = minLag;
	let bestScore = -1;
	let total = 0;
	for (let lag = minLag; lag <= maxLag; lag++) {
		let score = 0;
		for (let i = lag; i < onsets.length; i++) score += onsets[i] * onsets[i - lag];
		score /= onsets.length - lag;
		total += score;
		if (score > bestScore) {
			bestScore = score;
			bestLag = lag;
		}
	}
	const average = total / (maxLag - minLag + 1);
	const confidence = Math.max(0, Math.min(1, average > 0 ? (bestScore - average) / bestScore : 0));

	// Fase: el desplazamiento dentro de un periodo que más energía de onset acumula.
	let bestPhase = 0;
	let bestPhaseScore = -1;
	for (let phase = 0; phase < bestLag; phase++) {
		let score = 0;
		for (let i = phase; i < onsets.length; i += bestLag) score += onsets[i];
		if (score > bestPhaseScore) {
			bestPhaseScore = score;
			bestPhase = phase;
		}
	}

	const beats: number[] = [];
	for (let frame = bestPhase; frame < onsets.length; frame += bestLag) {
		beats.push(frame / framesPerSecond);
	}

	return { bpm: (framesPerSecond * 60) / bestLag, beats, confidence };
}
