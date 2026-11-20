import type { ElementAnimations } from "@/animation/types";
import { getScalarChannelValueAtTime } from "@/animation/interpolation";
import { generateUUID } from "@/utils/id";

/**
 * Keyframes "por ventana": permiten escribir una animación de entrada/salida
 * en un tramo del elemento sin pisar el resto de sus keyframes.
 *
 * Los keyframes creados llevan un id con prefijo `${prefix}-${side}-` para
 * poder quitarlos o reemplazarlos después sin tocar los demás.
 */

export interface WindowKey {
	/** Posición dentro de la ventana, de 0 a 1. */
	t: number;
	/** Valor absoluto, o "rest" = valor normal del elemento en ese instante. */
	v: number | "rest";
	/** Solo con "rest": rest * mul + add. */
	mul?: number;
	add?: number;
}

export interface WindowTrack {
	path: string;
	keys: WindowKey[];
}

export type WindowSide = "in" | "out";

export const DEFAULT_REST_VALUES: Record<string, number> = {
	opacity: 1,
	"transform.scaleX": 1,
	"transform.scaleY": 1,
	"transform.positionX": 0,
	"transform.positionY": 0,
	"transform.rotate": 0,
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

export function cloneAnimationsPlain(
	animations: ElementAnimations | undefined,
): Record<string, unknown> {
	return animations ? JSON.parse(JSON.stringify(animations)) : {};
}

/** Devuelve las mismas pistas con el tiempo invertido (para derivar la salida de la entrada). */
export function reverseTracks(tracks: WindowTrack[]): WindowTrack[] {
	return tracks.map((track) => ({
		path: track.path,
		keys: track.keys.map((key) => ({ ...key, t: 1 - key.t })).sort((a, b) => a.t - b.t),
	}));
}

/** Quita (in place) los keyframes de ese prefijo/lado. */
export function stripWindowKeys({
	animations,
	prefix,
	side,
}: {
	animations: Record<string, unknown>;
	prefix: string;
	side: WindowSide;
}): void {
	const idPrefix = `${prefix}-${side}-`;
	for (const path of Object.keys(animations)) {
		const data = animations[path];
		if (!isLeaf(data)) continue;
		data.keys = data.keys.filter((key) => !key.id.startsWith(idPrefix));
		if (data.keys.length === 0) delete animations[path];
	}
}

export function applyWindowKeys({
	source,
	tracks,
	windowStart,
	windowEnd,
	side,
	prefix,
	restValues,
}: {
	source: ElementAnimations | undefined;
	tracks: WindowTrack[];
	windowStart: number;
	windowEnd: number;
	side: WindowSide;
	prefix: string;
	/** Valores "normales" del elemento (p. ej. su posición base) cuando no tiene canal. */
	restValues?: Record<string, number>;
}): ElementAnimations {
	const animations = cloneAnimationsPlain(source);
	stripWindowKeys({ animations, prefix, side });

	for (const track of tracks) {
		const existing = isLeaf(animations[track.path])
			? (animations[track.path] as LeafChannel)
			: undefined;
		const kept = (existing?.keys ?? []).filter(
			(key) => key.time < windowStart || key.time > windowEnd,
		);
		const base: LeafChannel = { keys: kept };
		const fallback =
			restValues?.[track.path] ?? DEFAULT_REST_VALUES[track.path] ?? 0;

		const added: ScalarKey[] = track.keys.map(({ t, v, mul, add }) => {
			const time = Math.round(windowStart + t * (windowEnd - windowStart));
			let value: number;
			if (v === "rest") {
				const rest = getScalarChannelValueAtTime({
					channel: base as never,
					time,
					fallbackValue: fallback,
				});
				value = rest * (mul ?? 1) + (add ?? 0);
			} else {
				value = v;
			}
			return {
				id: `${prefix}-${side}-${generateUUID()}`,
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
