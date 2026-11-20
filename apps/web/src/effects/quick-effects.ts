import type { EditorCore } from "@/core";
import {
	applyWindowKeys,
	cloneAnimationsPlain,
	stripWindowKeys,
	type WindowKey,
	type WindowTrack,
} from "@/animation/window-keys";
import { VISUAL_ELEMENT_TYPES } from "@/timeline";
import type { TimelineElement } from "@/timeline";
import { TICKS_PER_SECOND } from "@/wasm";

export const QUICK_EFFECT_PREFIX = "fx";
/** Todos los efectos usan el lado "in" para su prefijo; así se quitan juntos. */
const SIDE = "in" as const;

export interface QuickEffectContext {
	canvasWidth: number;
	canvasHeight: number;
	/** Duración del tramo afectado, en segundos. */
	seconds: number;
	bpm: number;
	/** Multiplicador de fuerza (0.5 – 2). */
	intensity: number;
}

export interface QuickEffectDefinition {
	id: string;
	name: string;
	glyph: string;
	description: string;
	usesBpm?: boolean;
	build: (ctx: QuickEffectContext) => WindowTrack[];
}

const rest = (t: number, mul = 1, add = 0): WindowKey => ({
	t,
	v: "rest",
	mul,
	add,
});

/** Generador pseudoaleatorio determinista (el mismo efecto se ve igual siempre). */
function rng(seed: number) {
	let s = seed >>> 0;
	return () => {
		s = (s * 1664525 + 1013904223) >>> 0;
		return s / 0xffffffff;
	};
}

const clamp01 = (value: number) => Math.min(1, Math.max(0, value));

export const QUICK_EFFECTS: QuickEffectDefinition[] = [
	{
		id: "pulse",
		name: "Pulso",
		glyph: "♥",
		description: "Late al ritmo de la música (ajusta los BPM)",
		usesBpm: true,
		build: ({ seconds, bpm, intensity }) => {
			const beat = 60 / bpm;
			const amount = 0.06 * intensity;
			const keys: WindowKey[] = [];
			for (let at = 0; at < seconds; at += beat) {
				keys.push(rest(clamp01(at / seconds), 1 + amount));
				keys.push(rest(clamp01((at + beat * 0.55) / seconds), 1));
			}
			return [
				{ path: "transform.scaleX", keys },
				{ path: "transform.scaleY", keys },
			];
		},
	},
	{
		id: "shake",
		name: "Sacudida",
		glyph: "≋",
		description: "Temblor continuo de cámara",
		build: ({ canvasWidth, canvasHeight, seconds, intensity }) => {
			const random = rng(7);
			const step = 0.07;
			const x: WindowKey[] = [];
			const y: WindowKey[] = [];
			for (let at = 0; at <= seconds; at += step) {
				const t = clamp01(at / seconds);
				x.push(rest(t, 1, (random() - 0.5) * 2 * canvasWidth * 0.012 * intensity));
				y.push(rest(t, 1, (random() - 0.5) * 2 * canvasHeight * 0.008 * intensity));
			}
			return [
				{ path: "transform.positionX", keys: x },
				{ path: "transform.positionY", keys: y },
			];
		},
	},
	{
		id: "slow-zoom-in",
		name: "Zoom lento +",
		glyph: "⊕",
		description: "Se acerca despacio durante todo el clip",
		build: ({ intensity }) => {
			const end = 1 + 0.18 * intensity;
			return [
				{ path: "transform.scaleX", keys: [rest(0), rest(1, end)] },
				{ path: "transform.scaleY", keys: [rest(0), rest(1, end)] },
			];
		},
	},
	{
		id: "slow-zoom-out",
		name: "Zoom lento −",
		glyph: "⊖",
		description: "Empieza cerca y se aleja",
		build: ({ intensity }) => {
			const start = 1 + 0.18 * intensity;
			return [
				{ path: "transform.scaleX", keys: [rest(0, start), rest(1)] },
				{ path: "transform.scaleY", keys: [rest(0, start), rest(1)] },
			];
		},
	},
	{
		id: "float",
		name: "Flotar",
		glyph: "∿",
		description: "Sube y baja suavemente",
		build: ({ canvasHeight, seconds, intensity }) => {
			const keys: WindowKey[] = [];
			const period = 2;
			for (let at = 0; at <= seconds; at += period / 8) {
				keys.push(
					rest(
						clamp01(at / seconds),
						1,
						Math.sin((at / period) * Math.PI * 2) * canvasHeight * 0.015 * intensity,
					),
				);
			}
			return [{ path: "transform.positionY", keys }];
		},
	},
	{
		id: "sway",
		name: "Balanceo",
		glyph: "⟲",
		description: "Se inclina de lado a lado",
		build: ({ seconds, intensity }) => {
			const keys: WindowKey[] = [];
			const period = 2.4;
			for (let at = 0; at <= seconds; at += period / 8) {
				keys.push(
					rest(clamp01(at / seconds), 1, Math.sin((at / period) * Math.PI * 2) * 2.2 * intensity),
				);
			}
			return [{ path: "transform.rotate", keys }];
		},
	},
	{
		id: "glitch",
		name: "Glitch",
		glyph: "▚",
		description: "Saltos bruscos de posición e inclinación",
		build: ({ canvasWidth, seconds, intensity }) => {
			const random = rng(21);
			const x: WindowKey[] = [];
			const rot: WindowKey[] = [];
			let at = 0;
			while (at < seconds) {
				at += 0.25 + random() * 0.6;
				if (at >= seconds) break;
				const jump = (random() > 0.5 ? 1 : -1) * canvasWidth * (0.03 + random() * 0.03) * intensity;
				const tilt = (random() - 0.5) * 3 * intensity;
				const t = clamp01(at / seconds);
				const hold = 0.06 / seconds;
				x.push(rest(clamp01(t - 0.0001), 1, 0));
				x.push(rest(t, 1, jump));
				x.push(rest(clamp01(t + hold), 1, -jump * 0.5));
				x.push(rest(clamp01(t + hold * 2), 1, 0));
				rot.push(rest(clamp01(t - 0.0001), 1, 0));
				rot.push(rest(t, 1, tilt));
				rot.push(rest(clamp01(t + hold * 2), 1, 0));
			}
			if (x.length === 0) return [];
			return [
				{ path: "transform.positionX", keys: dedupe(x) },
				{ path: "transform.rotate", keys: dedupe(rot) },
			];
		},
	},
];

function dedupe(keys: WindowKey[]): WindowKey[] {
	const byT = new Map<number, WindowKey>();
	for (const key of keys) byT.set(Math.round(key.t * 1e6), key);
	return [...byT.values()].sort((a, b) => a.t - b.t);
}

export function getQuickEffect(id: string) {
	return QUICK_EFFECTS.find((effect) => effect.id === id);
}

function getSelectedVisuals(editor: EditorCore) {
	const refs = editor.selection.getSelectedElements();
	return editor.timeline
		.getElementsWithTracks({ elements: refs })
		.filter(({ element }) =>
			(VISUAL_ELEMENT_TYPES as readonly string[]).includes(element.type),
		);
}

export function applyQuickEffect({
	editor,
	effectId,
	intensity,
	bpm,
}: {
	editor: EditorCore;
	effectId: string;
	intensity: number;
	bpm: number;
}): { ok: boolean; message: string } {
	const definition = getQuickEffect(effectId);
	if (!definition) return { ok: false, message: "Efecto desconocido" };
	const targets = getSelectedVisuals(editor);
	if (targets.length === 0) {
		return { ok: false, message: "Selecciona un clip o texto en la línea de tiempo" };
	}

	const { canvasSize } = editor.project.getActive().settings;
	const updates = targets.flatMap(({ track, element }) => {
		const margin = Math.min(0.4 * TICKS_PER_SECOND, element.duration / 4);
		const windowStart = Math.round(margin);
		const windowEnd = Math.round(element.duration - margin);
		if (windowEnd - windowStart <= 0) return [];

		const tracks = definition.build({
			canvasWidth: canvasSize.width,
			canvasHeight: canvasSize.height,
			seconds: (windowEnd - windowStart) / TICKS_PER_SECOND,
			bpm,
			intensity,
		});
		if (tracks.length === 0) return [];

		const restValues: Record<string, number> = {};
		for (const path of [
			"transform.positionX",
			"transform.positionY",
			"transform.scaleX",
			"transform.scaleY",
			"transform.rotate",
		]) {
			const value = (element.params as Record<string, unknown>)[path];
			if (typeof value === "number") restValues[path] = value;
		}

		const animations = applyWindowKeys({
			source: element.animations,
			tracks,
			windowStart,
			windowEnd,
			side: SIDE,
			prefix: QUICK_EFFECT_PREFIX,
			restValues,
		});
		return [
			{
				trackId: track.id,
				elementId: element.id,
				patch: { animations } as Partial<TimelineElement>,
			},
		];
	});

	if (updates.length === 0) {
		return { ok: false, message: "El clip es demasiado corto para este efecto" };
	}
	editor.timeline.updateElements({ updates });
	return {
		ok: true,
		message: `«${definition.name}» aplicado a ${updates.length} elemento${updates.length > 1 ? "s" : ""}`,
	};
}

export function removeQuickEffects({
	editor,
}: {
	editor: EditorCore;
}): { ok: boolean; message: string } {
	const targets = getSelectedVisuals(editor);
	if (targets.length === 0) {
		return { ok: false, message: "Selecciona un clip o texto en la línea de tiempo" };
	}
	const updates = targets.map(({ track, element }) => {
		const animations = cloneAnimationsPlain(element.animations);
		stripWindowKeys({ animations, prefix: QUICK_EFFECT_PREFIX, side: SIDE });
		return {
			trackId: track.id,
			elementId: element.id,
			patch: { animations } as Partial<TimelineElement>,
		};
	});
	editor.timeline.updateElements({ updates });
	return { ok: true, message: "Efectos rápidos quitados" };
}
