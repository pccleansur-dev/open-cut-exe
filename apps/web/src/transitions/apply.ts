import type { EditorCore } from "@/core";
import type { ElementAnimations } from "@/animation/types";
import { getScalarChannelValueAtTime } from "@/animation";
import type {
	ImageElement,
	TimelineElement,
	VideoElement,
} from "@/timeline";
import { buildEffectElement } from "@/timeline/element-utils";
import { generateUUID } from "@/utils/id";
import { roundMediaTime, TICKS_PER_SECOND, type MediaTime } from "@/wasm";
import {
	getTransition,
	type TransitionTrack,
} from "./definitions";

type ClipElement = VideoElement | ImageElement;
export type TransitionWhere = "start" | "end";
export interface TransitionResult {
	ok: boolean;
	message: string;
}

const TRANSITION_EFFECT_PREFIX = "Transición:";
const DEFAULT_VALUE: Record<string, number> = {
	opacity: 1,
	"transform.scaleX": 1,
	"transform.scaleY": 1,
	"transform.positionX": 0,
	"transform.positionY": 0,
	"transform.rotate": 0,
};

type Boundary = {
	before: ClipElement | null;
	after: ClipElement | null;
	time: number;
};

type ScalarKey = {
	id: string;
	time: number;
	value: number;
	segmentToNext: "linear";
	tangentMode: "auto";
};
type LeafChannel = {
	keys: ScalarKey[];
	extrapolation?: { before: "hold" | "linear"; after: "hold" | "linear" };
};

function isLeaf(data: unknown): data is LeafChannel {
	return (
		typeof data === "object" &&
		data !== null &&
		Array.isArray((data as LeafChannel).keys)
	);
}

function getClips({ editor }: { editor: EditorCore }): ClipElement[] {
	const main = editor.scenes.getActiveScene().tracks.main;
	return (main.elements as TimelineElement[])
		.filter(
			(element): element is ClipElement =>
				element.type === "video" || element.type === "image",
		)
		.sort((a, b) => a.startTime - b.startTime);
}

function getBoundaries({ clips }: { clips: ClipElement[] }): Boundary[] {
	if (clips.length === 0) return [];
	const boundaries: Boundary[] = [
		{ before: null, after: clips[0], time: clips[0].startTime },
	];
	for (let i = 0; i < clips.length - 1; i++) {
		boundaries.push({
			before: clips[i],
			after: clips[i + 1],
			time: clips[i + 1].startTime,
		});
	}
	const last = clips[clips.length - 1];
	boundaries.push({
		before: last,
		after: null,
		time: last.startTime + last.duration,
	});
	return boundaries;
}

function pickBoundary({
	editor,
	clips,
	where,
	clipId,
}: {
	editor: EditorCore;
	clips: ClipElement[];
	where: TransitionWhere;
	clipId?: string;
}): { boundary: Boundary | null; reason: string } {
	const boundaries = getBoundaries({ clips });
	// Con un clip indicado (la API) no se mira la selección de la pantalla.
	const selected = clipId
		? [clipId]
		: editor.selection.getSelectedElements().map(({ elementId }) => elementId);
	const selectedClip = clips.find((clip) => selected.includes(clip.id));

	if (selectedClip) {
		const boundary = boundaries.find((candidate) =>
			where === "start"
				? candidate.after?.id === selectedClip.id
				: candidate.before?.id === selectedClip.id,
		);
		return { boundary: boundary ?? null, reason: selectedClip.name };
	}

	const playhead = editor.playback.getCurrentTime();
	let best: Boundary | null = null;
	for (const candidate of boundaries) {
		if (
			!best ||
			Math.abs(candidate.time - playhead) < Math.abs(best.time - playhead)
		) {
			best = candidate;
		}
	}
	return { boundary: best, reason: "el corte más cercano al cursor" };
}

function cloneAnimations(
	animations: ElementAnimations | undefined,
): Record<string, unknown> {
	return animations ? JSON.parse(JSON.stringify(animations)) : {};
}

function stripSide({
	animations,
	side,
}: {
	animations: Record<string, unknown>;
	side: "in" | "out";
}): void {
	const prefix = `tr-${side}-`;
	for (const path of Object.keys(animations)) {
		const data = animations[path];
		if (!isLeaf(data)) continue;
		data.keys = data.keys.filter((key) => !key.id.startsWith(prefix));
		if (data.keys.length === 0) delete animations[path];
	}
}

function applySide({
	source,
	tracks,
	windowStart,
	windowEnd,
	side,
}: {
	source: ElementAnimations | undefined;
	tracks: TransitionTrack[];
	windowStart: number;
	windowEnd: number;
	side: "in" | "out";
}): ElementAnimations {
	const animations = cloneAnimations(source);
	stripSide({ animations, side });

	for (const track of tracks) {
		const existing = isLeaf(animations[track.path])
			? (animations[track.path] as LeafChannel)
			: undefined;
		const kept = (existing?.keys ?? []).filter(
			(key) => key.time < windowStart || key.time > windowEnd,
		);
		const base: LeafChannel = { keys: kept };
		const fallback = DEFAULT_VALUE[track.path] ?? 0;

		const added: ScalarKey[] = track.keys.map(({ t, v }) => {
			const time = Math.round(windowStart + t * (windowEnd - windowStart));
			const value =
				v === "rest"
					? getScalarChannelValueAtTime({
							channel: base as never,
							time,
							fallbackValue: fallback,
						})
					: v;
			return {
				id: `tr-${side}-${generateUUID()}`,
				time,
				value,
				segmentToNext: "linear",
				tangentMode: "auto",
			};
		});

		const byTime = new Map<number, ScalarKey>();
		for (const key of [...kept, ...added]) byTime.set(key.time, key);
		const keys = [...byTime.values()].sort((a, b) => a.time - b.time);
		animations[track.path] = {
			keys,
			...(existing?.extrapolation && { extrapolation: existing.extrapolation }),
		};
	}

	return animations as ElementAnimations;
}

function findTransitionBlurs({
	editor,
	cutTime,
	tolerance,
}: {
	editor: EditorCore;
	cutTime: number;
	tolerance: number;
}): Array<{ trackId: string; elementId: string }> {
	const found: Array<{ trackId: string; elementId: string }> = [];
	for (const track of editor.scenes.getActiveScene().tracks.overlay) {
		if (track.type !== "effect") continue;
		for (const element of track.elements) {
			if (!element.name.startsWith(TRANSITION_EFFECT_PREFIX)) continue;
			const middle = element.startTime + element.duration / 2;
			if (Math.abs(middle - cutTime) <= tolerance) {
				found.push({ trackId: track.id, elementId: element.id });
			}
		}
	}
	return found;
}

function resolveWindow({
	boundary,
	durationSeconds,
}: {
	boundary: Boundary;
	durationSeconds: number;
}) {
	const total = Math.max(1, Math.round(durationSeconds * TICKS_PER_SECOND));
	const half = Math.floor(total / 2);
	const before = boundary.before
		? Math.min(half, Math.floor(boundary.before.duration / 2))
		: 0;
	const after = boundary.after
		? Math.min(half, Math.floor(boundary.after.duration / 2))
		: 0;
	return { half, before, after };
}

export function applyTransition({
	editor,
	transitionId,
	durationSeconds,
	where,
	clipId,
}: {
	editor: EditorCore;
	transitionId: string;
	durationSeconds: number;
	where: TransitionWhere;
	clipId?: string;
}): TransitionResult {
	const definition = getTransition(transitionId);
	if (!definition) return { ok: false, message: "Transición desconocida" };

	const clips = getClips({ editor });
	if (clips.length === 0) {
		return { ok: false, message: "Primero agrega clips a la pista principal" };
	}

	if (clipId && !clips.some((clip) => clip.id === clipId)) {
		return { ok: false, message: "El clip no está en la pista principal" };
	}
	const { boundary, reason } = pickBoundary({ editor, clips, where, clipId });
	if (!boundary) {
		return {
			ok: false,
			message:
				where === "start"
					? "Ese clip no tiene corte de inicio"
					: "Ese clip no tiene corte de final",
		};
	}

	const { canvasSize } = editor.project.getActive().settings;
	const ctx = {
		canvasWidth: canvasSize.width,
		canvasHeight: canvasSize.height,
	};
	const { half, before, after } = resolveWindow({ boundary, durationSeconds });
	const updates: Array<{
		trackId: string;
		elementId: string;
		patch: Partial<TimelineElement>;
	}> = [];
	const mainTrackId = editor.scenes.getActiveScene().tracks.main.id;

	if (boundary.before && before > 0) {
		const animations = applySide({
			source: boundary.before.animations,
			tracks: definition.out(ctx),
			windowStart: boundary.before.duration - before,
			windowEnd: boundary.before.duration,
			side: "out",
		});
		updates.push({
			trackId: mainTrackId,
			elementId: boundary.before.id,
			patch: { animations } as Partial<TimelineElement>,
		});
	}
	if (boundary.after && after > 0) {
		const animations = applySide({
			source: boundary.after.animations,
			tracks: definition.in(ctx),
			windowStart: 0,
			windowEnd: after,
			side: "in",
		});
		updates.push({
			trackId: mainTrackId,
			elementId: boundary.after.id,
			patch: { animations } as Partial<TimelineElement>,
		});
	}

	editor.timeline.updateElements({ updates });

	const stale = findTransitionBlurs({
		editor,
		cutTime: boundary.time,
		tolerance: Math.floor(TICKS_PER_SECOND / 4),
	});
	if (stale.length > 0) editor.timeline.deleteElements({ elements: stale });

	const layer: { effectType: string; params?: Record<string, number> } | undefined =
		definition.blur ? { effectType: "blur" } : definition.layer;
	if (layer) {
		const length = Math.max(1, (boundary.before ? before : 0) + (boundary.after ? after : 0));
		const startTime = Math.max(0, boundary.time - (boundary.before ? before : 0));
		const element = buildEffectElement({
			effectType: layer.effectType,
			startTime: roundMediaTime({ time: startTime }),
			duration: roundMediaTime({ time: length }) as MediaTime,
		});
		editor.timeline.insertElement({
			element: {
				...element,
				name: `${TRANSITION_EFFECT_PREFIX} ${definition.name}`,
				params: { ...element.params, ...layer.params },
			},
			placement: { mode: "auto", trackType: "effect" },
		});
	}

	return {
		ok: true,
		message: `«${definition.name}» aplicada en ${reason}`,
	};
}

export function removeTransition({
	editor,
	where,
	clipId,
}: {
	editor: EditorCore;
	where: TransitionWhere;
	clipId?: string;
}): TransitionResult {
	const clips = getClips({ editor });
	if (clips.length === 0) return { ok: false, message: "No hay clips" };
	if (clipId && !clips.some((clip) => clip.id === clipId)) {
		return { ok: false, message: "El clip no está en la pista principal" };
	}
	const { boundary, reason } = pickBoundary({ editor, clips, where, clipId });
	if (!boundary) return { ok: false, message: "No hay corte seleccionado" };

	const mainTrackId = editor.scenes.getActiveScene().tracks.main.id;
	const updates: Array<{
		trackId: string;
		elementId: string;
		patch: Partial<TimelineElement>;
	}> = [];
	const strip = (clip: ClipElement | null, side: "in" | "out") => {
		if (!clip) return;
		const animations = cloneAnimations(clip.animations);
		stripSide({ animations, side });
		updates.push({
			trackId: mainTrackId,
			elementId: clip.id,
			patch: { animations } as Partial<TimelineElement>,
		});
	};
	strip(boundary.before, "out");
	strip(boundary.after, "in");
	editor.timeline.updateElements({ updates });

	const stale = findTransitionBlurs({
		editor,
		cutTime: boundary.time,
		tolerance: Math.floor(TICKS_PER_SECOND / 4),
	});
	if (stale.length > 0) editor.timeline.deleteElements({ elements: stale });

	return { ok: true, message: `Transición quitada en ${reason}` };
}
