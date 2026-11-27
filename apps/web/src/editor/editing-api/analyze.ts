/**
 * Lo que le permite a la IA "oír" y "ver" el proyecto. Todo se procesa en el navegador;
 * a la API solo viajan el texto, los tiempos y las capturas pedidas.
 */
import type { EditorCore } from "@/core";
import { collectAudibleCandidates, decodeAudioToFloat32 } from "@/media/audio";
import { extractTimelineAudio } from "@/media/mediabunny";
import { CanvasRenderer } from "@/services/renderer/canvas-renderer";
import { buildScene } from "@/services/renderer/scene-builder";
import { transcriptionService } from "@/services/transcription/service";
import { DEFAULT_TRANSCRIPTION_SAMPLE_RATE } from "@/transcription/audio";
import type { TranscriptionLanguage } from "@/transcription/types";
import { mediaTimeFromSeconds, mediaTimeToSeconds } from "@/wasm";
import type { AnalysisCommand, EditingResult } from "./protocol";
import { findSilences } from "./ranges";

const FRAME_SIDE = 640;

export async function runAnalysis({
	editor,
	projectId,
	command,
	onStatus,
}: {
	editor: EditorCore;
	projectId: string;
	command: AnalysisCommand;
	onStatus: (status: string) => void;
}): Promise<EditingResult> {
	const project = editor.project.getActiveOrNull();
	const scene = editor.scenes.getActiveSceneOrNull();
	if (project?.metadata.id !== projectId || !scene) {
		throw new Error("The connected project is no longer active");
	}
	if (command.sceneId !== scene.id) {
		throw new Error("The active scene has changed. Inspect the project again.");
	}
	const totalDuration = editor.timeline.getTotalDuration();
	if (totalDuration <= 0) throw new Error("The project is empty");
	const mediaAssets = editor.media.getAssets();
	const durationSeconds = mediaTimeToSeconds({ time: totalDuration });

	if (command.type === "frames") {
		const { canvasSize, fps, background } = project.settings;
		const node = buildScene({
			tracks: scene.tracks,
			mediaAssets,
			duration: totalDuration,
			canvasSize,
			background,
		});
		const renderer = new CanvasRenderer({
			width: canvasSize.width,
			height: canvasSize.height,
			fps,
		});
		const scale = Math.min(
			1,
			FRAME_SIDE / Math.max(canvasSize.width, canvasSize.height),
		);
		const canvas = document.createElement("canvas");
		canvas.width = Math.round(canvasSize.width * scale);
		canvas.height = Math.round(canvasSize.height * scale);
		const lastFrame = editor.timeline.getLastFrameTime();
		const frames: EditingResult[] = [];
		for (const atSeconds of command.times) {
			onStatus("Tu IA está mirando el video…");
			const time = Math.min(
				mediaTimeFromSeconds({ seconds: atSeconds }),
				lastFrame,
			);
			await renderer.renderToCanvas({ node, time, targetCanvas: canvas });
			frames.push({
				seconds: atSeconds,
				jpegBase64: canvas.toDataURL("image/jpeg", 0.7).split(",")[1],
			});
		}
		return { width: canvas.width, height: canvas.height, frames };
	}

	const audible = collectAudibleCandidates({
		tracks: scene.tracks,
		mediaAssets,
	});
	if (audible.length === 0) throw new Error("The timeline has no audio");

	onStatus("Preparando el audio para tu IA…");
	const audioBlob = await extractTimelineAudio({
		tracks: scene.tracks,
		mediaAssets,
		totalDuration,
	});
	const { samples, sampleRate } = await decodeAudioToFloat32({
		audioBlob,
		sampleRate: DEFAULT_TRANSCRIPTION_SAMPLE_RATE,
	});
	const silences = findSilences({ samples, sampleRate });

	const result = await transcriptionService.transcribe({
		audioData: samples,
		language: command.language as TranscriptionLanguage | undefined,
		modelId: command.model === "tiny" ? "whisper-tiny" : "whisper-small",
		onProgress: (progress) =>
			onStatus(
				progress.status === "loading-model"
					? `Descargando el modelo de voz ${Math.round(progress.progress)}%`
					: "Transcribiendo para tu IA…",
			),
	});
	return {
		durationSeconds,
		segments: result.segments.map(({ start, end, text }) => ({
			startSeconds: start,
			endSeconds: end,
			text: text.trim(),
		})),
		silences,
	};
}
