"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Slider } from "@/components/ui/slider";
import { BeatDetector } from "@/effects/components/beat-detector";
import { useEditor } from "@/editor/use-editor";
import {
	QUICK_EFFECTS,
	applyQuickEffect,
	removeQuickEffects,
} from "@/effects/quick-effects";
import {
	QUICK_PREVIEW_CSS,
	QUICK_PREVIEW_SECONDS,
} from "@/effects/quick-preview-css";

export function QuickEffectsSection() {
	const editor = useEditor();
	const [intensity, setIntensity] = useState(1);
	const [bpm, setBpm] = useState(140);

	const report = (result: { ok: boolean; message: string }) => {
		if (result.ok) toast.success(result.message);
		else toast.error(result.message);
	};

	return (
		<div className="flex flex-col gap-3">
			<style>{QUICK_PREVIEW_CSS}</style>
			<BeatDetector onBpm={setBpm} />
			<span className="text-muted-foreground text-xs font-medium">
				Efectos rápidos (selecciona un clip)
			</span>

			<div className="flex flex-col gap-2">
				<div className="flex items-center justify-between">
					<span className="text-muted-foreground text-xs">Intensidad</span>
					<span className="text-xs tabular-nums">{intensity.toFixed(1)}×</span>
				</div>
				<Slider
					min={0.5}
					max={2}
					step={0.1}
					value={[intensity]}
					onValueChange={([value]) => setIntensity(value)}
				/>
			</div>

			<div className="flex flex-col gap-2">
				<div className="flex items-center justify-between">
					<span className="text-muted-foreground text-xs">Ritmo (para Pulso)</span>
					<span className="text-xs tabular-nums">{bpm} BPM</span>
				</div>
				<Slider
					min={60}
					max={200}
					step={1}
					value={[bpm]}
					onValueChange={([value]) => setBpm(value)}
				/>
			</div>

			<div
				className="grid gap-2"
				style={{ gridTemplateColumns: "repeat(auto-fill, minmax(80px, 1fr))" }}
			>
				{QUICK_EFFECTS.map((effect) => (
					<button
						key={effect.id}
						type="button"
						title={effect.description}
						onClick={() =>
							report(
								applyQuickEffect({
									editor,
									effectId: effect.id,
									intensity,
									bpm,
								}),
							)
						}
						className="pv-btn bg-accent hover:ring-primary/50 flex flex-col gap-1 rounded-md p-1 ring-1 ring-transparent transition"
					>
						<div className="relative flex aspect-[4/3] w-full items-center justify-center overflow-hidden rounded bg-black">
							<div
								className="pv-layer flex size-9 items-center justify-center rounded-md bg-gradient-to-br from-orange-500 to-red-700 text-base text-white"
								style={
									{
										"--pv-name": `pv-fx-${effect.id}`,
										"--pv-dur": `${QUICK_PREVIEW_SECONDS}s`,
									} as React.CSSProperties
								}
							>
								{effect.glyph}
							</div>
						</div>
						<span className="pb-0.5 text-[11px]">{effect.name}</span>
					</button>
				))}
			</div>

			<button
				type="button"
				onClick={() => report(removeQuickEffects({ editor }))}
				className="text-destructive hover:bg-destructive/10 rounded-md border border-dashed px-3 py-2 text-xs transition-colors"
			>
				Quitar efectos rápidos
			</button>
		</div>
	);
}
