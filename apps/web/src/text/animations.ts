import type { EditorCore } from "@/core";
import type { ElementAnimations } from "@/animation/types";
import {
	applyWindowKeys,
	cloneAnimationsPlain,
	reverseTracks,
	stripWindowKeys,
	type WindowTrack,
} from "@/animation/window-keys";
import type { TextElement, TimelineElement } from "@/timeline";
import { TICKS_PER_SECOND } from "@/wasm";

export const TEXT_ANIM_PREFIX = "ta";

export interface TextAnimationContext {
	canvasWidth: number;
	canvasHeight: number;
}

export interface TextAnimationDefinition {
	id: string;
	name: string;
	glyph: string;
	/** Pistas de la ENTRADA. La salida se genera invirtiendo el tiempo. */
	tracks: (ctx: TextAnimationContext) => WindowTrack[];
}

const r = (t: number, mul = 1, add = 0) => ({ t, v: "rest" as const, mul, add });

export const TEXT_ANIMATIONS: TextAnimationDefinition[] = [
	{
		id: "fade",
		name: "Fundido",
		glyph: "◐",
		tracks: () => [{ path: "opacity", keys: [{ t: 0, v: 0 }, r(1)] }],
	},
	{
		id: "pop",
		name: "Pop",
		glyph: "✸",
		tracks: () => [
			{ path: "opacity", keys: [{ t: 0, v: 0 }, r(0.4)] },
			{ path: "transform.scaleX", keys: [r(0, 0.4), r(0.65, 1.12), r(1)] },
			{ path: "transform.scaleY", keys: [r(0, 0.4), r(0.65, 1.12), r(1)] },
		],
	},
	{
		id: "slide-left",
		name: "Deslizar ←",
		glyph: "⇠",
		tracks: ({ canvasWidth }) => [
			{ path: "opacity", keys: [{ t: 0, v: 0 }, r(0.6)] },
			{ path: "transform.positionX", keys: [r(0, 1, -canvasWidth * 0.45), r(1)] },
		],
	},
	{
		id: "slide-right",
		name: "Deslizar →",
		glyph: "⇢",
		tracks: ({ canvasWidth }) => [
			{ path: "opacity", keys: [{ t: 0, v: 0 }, r(0.6)] },
			{ path: "transform.positionX", keys: [r(0, 1, canvasWidth * 0.45), r(1)] },
		],
	},
	{
		id: "slide-up",
		name: "Subir",
		glyph: "⇡",
		tracks: ({ canvasHeight }) => [
			{ path: "opacity", keys: [{ t: 0, v: 0 }, r(0.6)] },
			{ path: "transform.positionY", keys: [r(0, 1, canvasHeight * 0.12), r(1)] },
		],
	},
	{
		id: "drop",
		name: "Caída",
		glyph: "⤓",
		tracks: ({ canvasHeight }) => [
			{ path: "opacity", keys: [{ t: 0, v: 0 }, r(0.3)] },
			{
				path: "transform.positionY",
				keys: [r(0, 1, -canvasHeight * 0.18), r(0.65, 1, canvasHeight * 0.02), r(1)],
			},
		],
	},
	{
		id: "zoom",
		name: "Zoom",
		glyph: "⤢",
		tracks: () => [
			{ path: "opacity", keys: [{ t: 0, v: 0 }, r(0.6)] },
			{ path: "transform.scaleX", keys: [r(0, 1.9), r(1)] },
			{ path: "transform.scaleY", keys: [r(0, 1.9), r(1)] },
		],
	},
	{
		id: "shake",
		name: "Golpe",
		glyph: "≋",
		tracks: ({ canvasWidth }) => [
			{ path: "opacity", keys: [{ t: 0, v: 0 }, r(0.15)] },
			{
				path: "transform.positionX",
				keys: [
					r(0),
					r(0.2, 1, canvasWidth * 0.03),
					r(0.4, 1, -canvasWidth * 0.03),
					r(0.6, 1, canvasWidth * 0.02),
					r(0.8, 1, -canvasWidth * 0.01),
					r(1),
				],
			},
			{ path: "transform.scaleX", keys: [r(0, 1.5), r(0.3, 0.95), r(1)] },
			{ path: "transform.scaleY", keys: [r(0, 1.5), r(0.3, 0.95), r(1)] },
		],
	},
];

export function getTextAnimation(id: string) {
	return TEXT_ANIMATIONS.find((animation) => animation.id === id);
}

export type TextAnimationSide = "in" | "out" | "both";

export function readRestValues(element: {
	params: Record<string, unknown>;
}): Record<string, number> {
	const rest: Record<string, number> = {};
	for (const path of [
		"transform.positionX",
		"transform.positionY",
		"transform.scaleX",
		"transform.scaleY",
		"transform.rotate",
		"opacity",
	]) {
		const value = element.params[path];
		if (typeof value === "number") rest[path] = value;
	}
	return rest;
}

/** Construye las animaciones de entrada/salida para un texto (sirve también para plantillas nuevas). */
export function buildTextAnimations({
	source,
	element,
	animationId,
	side,
	seconds,
	ctx,
}: {
	source: ElementAnimations | undefined;
	element: { duration: number; params: Record<string, unknown> };
	animationId: string;
	side: TextAnimationSide;
	seconds: number;
	ctx: TextAnimationContext;
}): ElementAnimations | undefined {
	const definition = getTextAnimation(animationId);
	if (!definition) return source;

	const restValues = readRestValues(element);
	const length = Math.min(
		Math.round(seconds * TICKS_PER_SECOND),
		Math.floor(element.duration / 2),
	);
	let animations = source;
	if (side === "in" || side === "both") {
		animations = applyWindowKeys({
			source: animations,
			tracks: definition.tracks(ctx),
			windowStart: 0,
			windowEnd: length,
			side: "in",
			prefix: TEXT_ANIM_PREFIX,
			restValues,
		});
	}
	if (side === "out" || side === "both") {
		animations = applyWindowKeys({
			source: animations,
			tracks: reverseTracks(definition.tracks(ctx)),
			windowStart: element.duration - length,
			windowEnd: element.duration,
			side: "out",
			prefix: TEXT_ANIM_PREFIX,
			restValues,
		});
	}
	return animations;
}

function getContext(editor: EditorCore): TextAnimationContext {
	const { canvasSize } = editor.project.getActive().settings;
	return { canvasWidth: canvasSize.width, canvasHeight: canvasSize.height };
}

function getSelectedTexts(editor: EditorCore) {
	const refs = editor.selection.getSelectedElements();
	return editor.timeline
		.getElementsWithTracks({ elements: refs })
		.filter(
			(entry): entry is { track: (typeof entry)["track"]; element: TextElement } =>
				entry.element.type === "text",
		);
}

export function applyTextAnimation({
	editor,
	animationId,
	side,
	seconds,
}: {
	editor: EditorCore;
	animationId: string;
	side: TextAnimationSide;
	seconds: number;
}): { ok: boolean; message: string } {
	const texts = getSelectedTexts(editor);
	if (texts.length === 0) {
		return { ok: false, message: "Selecciona un texto en la línea de tiempo" };
	}
	const ctx = getContext(editor);
	const updates = texts.map(({ track, element }) => ({
		trackId: track.id,
		elementId: element.id,
		patch: {
			animations: buildTextAnimations({
				source: element.animations,
				element,
				animationId,
				side,
				seconds,
				ctx,
			}),
		} as Partial<TimelineElement>,
	}));
	editor.timeline.updateElements({ updates });
	const name = getTextAnimation(animationId)?.name ?? animationId;
	return {
		ok: true,
		message: `Animación «${name}» aplicada a ${texts.length} texto${texts.length > 1 ? "s" : ""}`,
	};
}

export function removeTextAnimation({ editor }: { editor: EditorCore }) {
	const texts = getSelectedTexts(editor);
	if (texts.length === 0) {
		return { ok: false, message: "Selecciona un texto en la línea de tiempo" };
	}
	const updates = texts.map(({ track, element }) => {
		const animations = cloneAnimationsPlain(element.animations);
		stripWindowKeys({ animations, prefix: TEXT_ANIM_PREFIX, side: "in" });
		stripWindowKeys({ animations, prefix: TEXT_ANIM_PREFIX, side: "out" });
		return {
			trackId: track.id,
			elementId: element.id,
			patch: { animations } as Partial<TimelineElement>,
		};
	});
	editor.timeline.updateElements({ updates });
	return { ok: true, message: "Animación de texto quitada" };
}
