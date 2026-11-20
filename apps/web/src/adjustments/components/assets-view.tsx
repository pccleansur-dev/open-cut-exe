"use client";

import { useState } from "react";
import { toast } from "sonner";
import { PanelView } from "@/components/editor/panels/assets/views/base-panel";
import { Slider } from "@/components/ui/slider";
import { colorEffectDefinitions } from "@/effects/definitions/color";
import { useEditor } from "@/editor/use-editor";
import { VISUAL_ELEMENT_TYPES } from "@/timeline";
import { buildEffectElement } from "@/timeline/element-utils";
import { roundMediaTime } from "@/wasm";

type AdjustmentKey =
	| "brightness"
	| "contrast"
	| "saturation"
	| "temperature"
	| "tint"
	| "vignette";

const CONTROLS: { key: AdjustmentKey; label: string; min: number; max: number }[] = [
	{ key: "brightness", label: "Brillo", min: -100, max: 100 },
	{ key: "contrast", label: "Contraste", min: -100, max: 100 },
	{ key: "saturation", label: "Saturación", min: -100, max: 100 },
	{ key: "temperature", label: "Temperatura", min: -100, max: 100 },
	{ key: "tint", label: "Tinte", min: -100, max: 100 },
	{ key: "vignette", label: "Viñeta", min: 0, max: 100 },
];

const NEUTRAL: Record<AdjustmentKey, number> = {
	brightness: 0,
	contrast: 0,
	saturation: 0,
	temperature: 0,
	tint: 0,
	vignette: 0,
};

// Los looks ya definidos (Cine, Deportivo...) sirven como puntos de partida.
const PRESETS = colorEffectDefinitions
	.filter((definition) => definition.type !== "color-adjust")
	.map((definition) => ({
		id: definition.type,
		name: definition.name,
		values: {
			...NEUTRAL,
			...Object.fromEntries(
				definition.params.map((param) => [param.key, Number(param.default)]),
			),
		} as Record<AdjustmentKey, number>,
	}));

export function AdjustmentView() {
	const editor = useEditor();
	const [values, setValues] = useState<Record<AdjustmentKey, number>>(NEUTRAL);

	const changed = CONTROLS.some(({ key }) => values[key] !== 0);

	const apply = () => {
		if (!changed) {
			toast.error("Mueve algún deslizador o elige un look primero");
			return;
		}

		// Si hay un clip seleccionado, el ajuste cubre ese clip; si no, todo el proyecto.
		const [selected] = editor.timeline
			.getElementsWithTracks({ elements: editor.selection.getSelectedElements() })
			.filter(({ element }) =>
				(VISUAL_ELEMENT_TYPES as readonly string[]).includes(element.type),
			);
		const startTime = selected ? selected.element.startTime : 0;
		const duration = selected ? selected.element.duration : editor.timeline.getTotalDuration();
		if (duration <= 0) {
			toast.error("El proyecto está vacío");
			return;
		}

		const element = buildEffectElement({
			effectType: "color-adjust",
			startTime: roundMediaTime({ time: startTime }),
			duration: roundMediaTime({ time: duration }),
		});
		editor.timeline.insertElement({
			element: {
				...element,
				name: selected ? `Ajuste · ${selected.element.name}` : "Ajuste de color",
				params: { ...element.params, ...values },
			},
			placement: { mode: "auto", trackType: "effect" },
		});
		toast.success(
			selected
				? "Ajuste aplicado al clip seleccionado"
				: "Ajuste aplicado a todo el proyecto",
		);
	};

	return (
		<PanelView title="Adjustment">
			<div className="flex flex-col gap-4">
				<p className="text-muted-foreground text-xs leading-relaxed">
					Elige un look o mueve los deslizadores y pulsa aplicar. Con un clip seleccionado el
					ajuste cubre ese clip; sin selección, todo el proyecto. Luego puedes afinarlo en
					sus propiedades.
				</p>

				<div className="flex flex-col gap-2">
					<span className="text-muted-foreground text-xs font-medium">Looks</span>
					<div className="flex flex-wrap gap-1.5">
						{PRESETS.map((preset) => (
							<button
								key={preset.id}
								type="button"
								onClick={() => setValues(preset.values)}
								className="bg-accent hover:ring-primary/50 rounded-full px-3 py-1 text-xs ring-1 ring-transparent transition"
							>
								{preset.name}
							</button>
						))}
					</div>
				</div>

				<div className="flex flex-col gap-3">
					{CONTROLS.map((control) => (
						<div key={control.key} className="flex flex-col gap-1.5">
							<div className="flex items-center justify-between">
								<span className="text-muted-foreground text-xs">{control.label}</span>
								<span className="text-xs tabular-nums">{values[control.key]}</span>
							</div>
							<Slider
								min={control.min}
								max={control.max}
								step={1}
								value={[values[control.key]]}
								onValueChange={([value]) =>
									setValues((current) => ({ ...current, [control.key]: value }))
								}
							/>
						</div>
					))}
				</div>

				<div className="grid grid-cols-2 gap-2">
					<button
						type="button"
						onClick={() => setValues(NEUTRAL)}
						className="rounded-md border px-3 py-2 text-xs transition-colors hover:bg-accent"
					>
						Restablecer
					</button>
					<button
						type="button"
						onClick={apply}
						className="bg-primary text-primary-foreground rounded-md px-3 py-2 text-xs font-medium transition-opacity hover:opacity-90"
					>
						Aplicar
					</button>
				</div>
			</div>
		</PanelView>
	);
}
