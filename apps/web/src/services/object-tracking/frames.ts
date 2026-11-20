/**
 * Extrae frames de un video a una cadencia fija para el seguimiento de objetos.
 * Usa mediabunny (VideoSampleSink) y un OffscreenCanvas; opcionalmente reduce la
 * resolución para que el tracking sea liviano. No tiene test unitario porque
 * depende de decodificar un video real en el navegador.
 */
import { Input, ALL_FORMATS, BlobSource, VideoSampleSink } from "mediabunny";

export interface SampledFrame {
	time: number;
	data: Uint8ClampedArray;
	width: number;
	height: number;
}

export interface SampleVideoFramesResult {
	frames: SampledFrame[];
	/** Escala aplicada respecto al video original (1 = sin reducir). */
	scale: number;
	originalWidth: number;
	originalHeight: number;
}

export async function sampleVideoFrames({
	file,
	fps = 8,
	maxFrames = 300,
	maxDimension = 640,
	onProgress,
}: {
	file: File;
	fps?: number;
	maxFrames?: number;
	maxDimension?: number;
	onProgress?: ({ progress }: { progress: number }) => void;
}): Promise<SampleVideoFramesResult> {
	const input = new Input({ source: new BlobSource(file), formats: ALL_FORMATS });
	try {
		const duration = await input.computeDuration();
		const track = await input.getPrimaryVideoTrack();
		if (!track) throw new Error("El archivo no tiene pista de video");
		if (!(await track.canDecode())) {
			throw new Error("Este video no se puede decodificar en el navegador");
		}

		const originalWidth = track.displayWidth;
		const originalHeight = track.displayHeight;
		const scale = Math.min(
			1,
			maxDimension / Math.max(originalWidth, originalHeight),
		);
		const width = Math.max(1, Math.round(originalWidth * scale));
		const height = Math.max(1, Math.round(originalHeight * scale));

		const canvas = new OffscreenCanvas(width, height);
		const ctx = canvas.getContext("2d", { willReadFrequently: true });
		if (!ctx) throw new Error("No se pudo crear el lienzo");

		const sink = new VideoSampleSink(track);
		const step = 1 / fps;
		const count = Math.max(
			1,
			Math.min(maxFrames, Math.floor(duration * fps) || 1),
		);

		const frames: SampledFrame[] = [];
		for (let i = 0; i < count; i++) {
			const time = i * step;
			const sample = await sink.getSample(time);
			if (!sample) continue;
			try {
				sample.draw(ctx, 0, 0, width, height);
			} finally {
				sample.close();
			}
			const image = ctx.getImageData(0, 0, width, height);
			frames.push({ time, data: image.data, width, height });
			onProgress?.({ progress: Math.round(((i + 1) / count) * 100) });
		}

		return { frames, scale, originalWidth, originalHeight };
	} finally {
		input.dispose();
	}
}
