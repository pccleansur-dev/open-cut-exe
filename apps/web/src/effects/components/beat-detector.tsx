"use client";

import { useState } from "react";
import { toast } from "sonner";
import { useEditor } from "@/editor/use-editor";
import { analyzeBeats, type BeatAnalysis } from "@/media/beat-detection";
import { roundMediaTime, TICKS_PER_SECOND } from "@/wasm";

const MAX_MARKERS = 200;

/** Detecta el ritmo de la música del proyecto y lo usa para los efectos que laten al compás. */
export function BeatDetector({
	onBpm,
}: {
	onBpm: (bpm: number) => void;
}) {
	const editor = useEditor();
	const [busy, setBusy] = useState(false);
	const [analysis, setAnalysis] = useState<BeatAnalysis | null>(null);

	const detect = async (): Promise<BeatAnalysis | null> => {
		const audio = editor.media.getAssets().find((asset) => asset.type === "audio");
		if (!audio) {
			toast.error("Importa primero un archivo de audio al proyecto");
			return null;
		}
		setBusy(true);
		try {
			const result = await analyzeBeats(audio.file);
			setAnalysis(result);
			return result;
		} catch (error) {
			toast.error(error instanceof Error ? error.message : "No se pudo analizar el audio");
			return null;
		} finally {
			setBusy(false);
		}
	};

	const handleDetect = async () => {
		const result = await detect();
		if (!result) return;
		const bpm = Math.max(60, Math.min(200, Math.round(result.bpm)));
		onBpm(bpm);
		toast.success(
			`Ritmo detectado: ${bpm} BPM${result.confidence < 0.2 ? " (poco seguro: la música tiene un pulso débil)" : ""}`,
		);
	};

	const handleMark = async () => {
		const result = analysis ?? (await detect());
		if (!result) return;
		const beats = result.beats.slice(0, MAX_MARKERS);
		for (const beat of beats) {
			await editor.scenes.toggleBookmark({
				time: roundMediaTime({ time: beat * TICKS_PER_SECOND }),
			});
		}
		toast.success(`${beats.length} marcadores de ritmo añadidos a la línea de tiempo`);
	};

	return (
		<div className="bg-accent/40 flex flex-col gap-2 rounded-md p-2 text-xs">
			<span className="text-muted-foreground">
				Ritmo de la música{analysis ? `: ${Math.round(analysis.bpm)} BPM` : ""}
			</span>
			<div className="grid grid-cols-2 gap-2">
				<button
					type="button"
					disabled={busy}
					onClick={handleDetect}
					className="bg-background hover:bg-accent rounded-md border px-2 py-1.5 disabled:opacity-60"
				>
					{busy ? "Analizando…" : "Detectar BPM"}
				</button>
				<button
					type="button"
					disabled={busy}
					onClick={handleMark}
					className="bg-background hover:bg-accent rounded-md border px-2 py-1.5 disabled:opacity-60"
				>
					Marcar beats
				</button>
			</div>
		</div>
	);
}
