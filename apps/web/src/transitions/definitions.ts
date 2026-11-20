/**
 * Transiciones basadas en keyframes.
 *
 * Cada transición describe cómo SALE el clip anterior (`out`) y cómo ENTRA el
 * clip siguiente (`in`) en un corte. `t` va de 0 a 1 dentro de la ventana de
 * cada lado; `v` es el valor absoluto, o "rest" para "el valor normal del clip
 * en ese punto" (así no se pisa un zoom/push que el clip ya tuviera).
 */

export type RestValue = "rest";

export interface TransitionKey {
	t: number;
	v: number | RestValue;
}

export interface TransitionTrack {
	path: string;
	keys: TransitionKey[];
}

export interface TransitionContext {
	canvasWidth: number;
	canvasHeight: number;
}

export interface TransitionDefinition {
	id: string;
	name: string;
	description: string;
	glyph: string;
	out: (ctx: TransitionContext) => TransitionTrack[];
	in: (ctx: TransitionContext) => TransitionTrack[];
	/** Si es true, además se inserta un efecto Blur en una pista de efectos. */
	blur?: boolean;
	/** Efecto de capa (de la lista de efectos) que se inserta sobre el corte, con estos parámetros. */
	layer?: { effectType: string; params?: Record<string, number> };
}

const k = (t: number, v: number | RestValue): TransitionKey => ({ t, v });

const BASE_TRANSITIONS: TransitionDefinition[] = [
	{
		id: "fade",
		name: "Fundido",
		description: "Baja a negro y vuelve",
		glyph: "◐",
		out: () => [{ path: "opacity", keys: [k(0, "rest"), k(1, 0)] }],
		in: () => [{ path: "opacity", keys: [k(0, 0), k(1, "rest")] }],
	},
	{
		id: "zoom-in",
		name: "Zoom in",
		description: "Se acerca y salta al siguiente",
		glyph: "⤢",
		out: () => [
			{ path: "transform.scaleX", keys: [k(0, "rest"), k(1, 1.7)] },
			{ path: "transform.scaleY", keys: [k(0, "rest"), k(1, 1.7)] },
			{ path: "opacity", keys: [k(0, "rest"), k(1, 0)] },
		],
		in: () => [
			{ path: "transform.scaleX", keys: [k(0, 0.6), k(1, "rest")] },
			{ path: "transform.scaleY", keys: [k(0, 0.6), k(1, "rest")] },
			{ path: "opacity", keys: [k(0, 0), k(1, "rest")] },
		],
	},
	{
		id: "zoom-out",
		name: "Zoom out",
		description: "Se aleja y entra desde cerca",
		glyph: "⤡",
		out: () => [
			{ path: "transform.scaleX", keys: [k(0, "rest"), k(1, 0.5)] },
			{ path: "transform.scaleY", keys: [k(0, "rest"), k(1, 0.5)] },
			{ path: "opacity", keys: [k(0, "rest"), k(1, 0)] },
		],
		in: () => [
			{ path: "transform.scaleX", keys: [k(0, 1.7), k(1, "rest")] },
			{ path: "transform.scaleY", keys: [k(0, 1.7), k(1, "rest")] },
			{ path: "opacity", keys: [k(0, 0), k(1, "rest")] },
		],
	},
	{
		id: "slide-left",
		name: "Deslizar ←",
		description: "Empuja hacia la izquierda",
		glyph: "⇠",
		out: ({ canvasWidth }) => [
			{ path: "transform.positionX", keys: [k(0, "rest"), k(1, -canvasWidth)] },
		],
		in: ({ canvasWidth }) => [
			{ path: "transform.positionX", keys: [k(0, canvasWidth), k(1, "rest")] },
		],
	},
	{
		id: "slide-right",
		name: "Deslizar →",
		description: "Empuja hacia la derecha",
		glyph: "⇢",
		out: ({ canvasWidth }) => [
			{ path: "transform.positionX", keys: [k(0, "rest"), k(1, canvasWidth)] },
		],
		in: ({ canvasWidth }) => [
			{ path: "transform.positionX", keys: [k(0, -canvasWidth), k(1, "rest")] },
		],
	},
	{
		id: "slide-up",
		name: "Deslizar ↑",
		description: "Sube y entra desde abajo",
		glyph: "⇡",
		out: ({ canvasHeight }) => [
			{ path: "transform.positionY", keys: [k(0, "rest"), k(1, -canvasHeight)] },
		],
		in: ({ canvasHeight }) => [
			{ path: "transform.positionY", keys: [k(0, canvasHeight), k(1, "rest")] },
		],
	},
	{
		id: "spin",
		name: "Giro",
		description: "Gira y se encoge",
		glyph: "↻",
		out: () => [
			{ path: "transform.rotate", keys: [k(0, "rest"), k(1, 90)] },
			{ path: "transform.scaleX", keys: [k(0, "rest"), k(1, 0.3)] },
			{ path: "transform.scaleY", keys: [k(0, "rest"), k(1, 0.3)] },
			{ path: "opacity", keys: [k(0, "rest"), k(1, 0)] },
		],
		in: () => [
			{ path: "transform.rotate", keys: [k(0, -90), k(1, "rest")] },
			{ path: "transform.scaleX", keys: [k(0, 0.3), k(1, "rest")] },
			{ path: "transform.scaleY", keys: [k(0, 0.3), k(1, "rest")] },
			{ path: "opacity", keys: [k(0, 0), k(1, "rest")] },
		],
	},
	{
		id: "shake",
		name: "Sacudida",
		description: "Golpe con temblor (ideal para combate)",
		glyph: "≋",
		out: ({ canvasWidth }) => [
			{
				path: "transform.positionX",
				keys: [
					k(0, "rest"),
					k(0.25, canvasWidth * 0.04),
					k(0.5, -canvasWidth * 0.04),
					k(0.75, canvasWidth * 0.025),
					k(1, 0),
				],
			},
			{ path: "transform.scaleX", keys: [k(0, "rest"), k(1, 1.25)] },
			{ path: "transform.scaleY", keys: [k(0, "rest"), k(1, 1.25)] },
			{ path: "opacity", keys: [k(0, "rest"), k(0.8, "rest"), k(1, 0)] },
		],
		in: ({ canvasWidth }) => [
			{
				path: "transform.positionX",
				keys: [
					k(0, 0),
					k(0.25, -canvasWidth * 0.04),
					k(0.5, canvasWidth * 0.04),
					k(0.75, -canvasWidth * 0.025),
					k(1, "rest"),
				],
			},
			{ path: "transform.scaleX", keys: [k(0, 1.25), k(1, "rest")] },
			{ path: "transform.scaleY", keys: [k(0, 1.25), k(1, "rest")] },
			{ path: "opacity", keys: [k(0, 0), k(0.2, "rest"), k(1, "rest")] },
		],
	},
	{
		id: "flicker",
		name: "Parpadeo",
		description: "Destellos rápidos",
		glyph: "✦",
		out: () => [
			{
				path: "opacity",
				keys: [k(0, "rest"), k(0.25, 0.1), k(0.5, "rest"), k(0.75, 0.1), k(1, 0)],
			},
		],
		in: () => [
			{
				path: "opacity",
				keys: [k(0, 0), k(0.25, "rest"), k(0.5, 0.1), k(0.75, "rest"), k(1, "rest")],
			},
		],
	},
	{
		id: "blur",
		name: "Desenfoque",
		description: "Blur sobre el corte + fundido suave",
		glyph: "◍",
		blur: true,
		out: () => [{ path: "opacity", keys: [k(0, "rest"), k(1, 0.25)] }],
		in: () => [{ path: "opacity", keys: [k(0, 0.25), k(1, "rest")] }],
	},
];

/** Transiciones que además insertan un efecto de capa con shader (rgb-split, glow...). */
const LAYERED_TRANSITIONS: TransitionDefinition[] = [
	{
		id: "glitch",
		name: "Glitch",
		description: "Saltos y aberración RGB en el corte",
		glyph: "▚",
		layer: { effectType: "rgb-split", params: { amount: 28, angle: 12 } },
		out: ({ canvasWidth }) => [
			{
				path: "transform.positionX",
				keys: [
					k(0, "rest"),
					k(0.3, canvasWidth * 0.05),
					k(0.55, -canvasWidth * 0.04),
					k(0.8, canvasWidth * 0.06),
					k(1, 0),
				],
			},
			{ path: "opacity", keys: [k(0, "rest"), k(0.7, "rest"), k(1, 0)] },
		],
		in: ({ canvasWidth }) => [
			{
				path: "transform.positionX",
				keys: [
					k(0, -canvasWidth * 0.06),
					k(0.3, canvasWidth * 0.04),
					k(0.6, -canvasWidth * 0.03),
					k(1, "rest"),
				],
			},
			{ path: "opacity", keys: [k(0, 0), k(0.3, "rest")] },
		],
	},
	{
		id: "flash",
		name: "Destello",
		description: "Resplandor intenso que ciega y revela",
		glyph: "✺",
		layer: { effectType: "glow", params: { intensity: 200, radius: 70, threshold: 0 } },
		out: () => [
			{ path: "transform.scaleX", keys: [k(0, "rest"), k(1, 1.15)] },
			{ path: "transform.scaleY", keys: [k(0, "rest"), k(1, 1.15)] },
			{ path: "opacity", keys: [k(0, "rest"), k(1, 0.35)] },
		],
		in: () => [
			{ path: "transform.scaleX", keys: [k(0, 1.15), k(1, "rest")] },
			{ path: "transform.scaleY", keys: [k(0, 1.15), k(1, "rest")] },
			{ path: "opacity", keys: [k(0, 0.35), k(1, "rest")] },
		],
	},
];

export const TRANSITIONS: TransitionDefinition[] = [...BASE_TRANSITIONS, ...LAYERED_TRANSITIONS];

export function getTransition(id: string): TransitionDefinition | undefined {
	return TRANSITIONS.find((transition) => transition.id === id);
}
