"use client";

import { useState } from "react";
import { toast } from "sonner";
import { PanelView } from "@/components/editor/panels/assets/views/base-panel";
import { Slider } from "@/components/ui/slider";
import { useEditor } from "@/editor/use-editor";
import { cn } from "@/utils/ui";
import { TRANSITIONS } from "@/transitions/definitions";
import { TRANSITION_PREVIEW_CSS } from "@/transitions/preview-css";
import {
	applyTransition,
	removeTransition,
	type TransitionResult,
	type TransitionWhere,
} from "@/transitions/apply";

/** Mini animación en bucle: el clip A sale y entra el clip B con el estilo de la transición. */
function TransitionPreview({ id }: { id: string }) {
	const layer = "trp-layer absolute inset-0 flex items-center justify-center text-sm font-bold text-white";
	return (
		<div className="relative aspect-[4/3] w-full overflow-hidden rounded bg-black">
			<div
				className={cn(layer, "trp-layer-a bg-gradient-to-br from-orange-500 to-red-700")}
				style={{ "--trp-name": `trp-${id}-a` } as React.CSSProperties}
			>
				A
			</div>
			<div
				className={cn(layer, "trp-layer-b bg-gradient-to-br from-sky-400 to-indigo-600")}
				style={{ "--trp-name": `trp-${id}-b` } as React.CSSProperties}
			>
				B
			</div>
		</div>
	);
}

export function TransitionsView() {
	const editor = useEditor();
	const [where, setWhere] = useState<TransitionWhere>("start");
	const [duration, setDuration] = useState(0.6);

	const report = (result: TransitionResult) => {
		if (result.ok) toast.success(result.message);
		else toast.error(result.message);
	};

	return (
		<PanelView title="Transiciones">
			<style>{TRANSITION_PREVIEW_CSS}</style>
			<div className="flex flex-col gap-4">
				<p className="text-muted-foreground text-xs leading-relaxed">
					Selecciona un clip en la línea de tiempo y pulsa una transición. Sin
					selección, se usa el corte más cercano al cursor.
				</p>

				<div className="flex flex-col gap-2">
					<span className="text-muted-foreground text-xs">Aplicar en</span>
					<div className="bg-accent grid grid-cols-2 gap-1 rounded-md p-1">
						{(
							[
								["start", "Inicio del clip"],
								["end", "Final del clip"],
							] as const
						).map(([value, label]) => (
							<button
								key={value}
								type="button"
								onClick={() => setWhere(value)}
								className={cn(
									"rounded px-2 py-1.5 text-xs transition-colors",
									where === value
										? "bg-background text-foreground shadow-sm"
										: "text-muted-foreground hover:text-foreground",
								)}
							>
								{label}
							</button>
						))}
					</div>
				</div>

				<div className="flex flex-col gap-2">
					<div className="flex items-center justify-between">
						<span className="text-muted-foreground text-xs">Duración</span>
						<span className="text-xs tabular-nums">
							{duration.toFixed(1)} s
						</span>
					</div>
					<Slider
						min={0.2}
						max={2}
						step={0.1}
						value={[duration]}
						onValueChange={([value]) => setDuration(value)}
					/>
				</div>

				<div
					className="grid gap-2"
					style={{ gridTemplateColumns: "repeat(auto-fill, minmax(96px, 1fr))" }}
				>
					{TRANSITIONS.map((transition) => (
						<button
							key={transition.id}
							type="button"
							title={transition.description}
							onClick={() =>
								report(
									applyTransition({
										editor,
										transitionId: transition.id,
										durationSeconds: duration,
										where,
									}),
								)
							}
							className="trp-btn bg-accent hover:bg-accent/70 hover:ring-primary/50 flex flex-col gap-1.5 rounded-md p-1.5 text-center ring-1 ring-transparent transition"
						>
							<TransitionPreview id={transition.id} />
							<span className="pb-0.5 text-xs">{transition.name}</span>
						</button>
					))}
				</div>

				<button
					type="button"
					onClick={() => report(removeTransition({ editor, where }))}
					className="text-destructive hover:bg-destructive/10 rounded-md border border-dashed px-3 py-2 text-xs transition-colors"
				>
					Quitar transición
				</button>
			</div>
		</PanelView>
	);
}
