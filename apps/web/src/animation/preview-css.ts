import type { WindowTrack } from "@/animation/window-keys";

/**
 * Utilidades para convertir pistas de keyframes (las mismas que usan las
 * transiciones, animaciones de texto y efectos rápidos) en @keyframes de CSS.
 * Sirven para dibujar mini vistas previas que SOLO se animan al pasar el mouse.
 *
 * Las posiciones se interpretan sobre un lienzo ficticio de 1000 x 1000, de
 * modo que 1 px = 0,1 % del tamaño del cuadro de vista previa.
 */

export const PREVIEW_CANVAS = { canvasWidth: 1000, canvasHeight: 1000 };

export const REST_STATE: Record<string, number> = {
	opacity: 1,
	"transform.scaleX": 1,
	"transform.scaleY": 1,
	"transform.positionX": 0,
	"transform.positionY": 0,
	"transform.rotate": 0,
};

export type PreviewState = Record<string, number>;

function keyValue(
	key: WindowTrack["keys"][number],
	path: string,
	base: PreviewState,
): number {
	if (key.v !== "rest") return key.v;
	return base[path] * (key.mul ?? 1) + (key.add ?? 0);
}

function valueAt(
	tracks: WindowTrack[],
	path: string,
	t: number,
	base: PreviewState,
): number {
	const track = tracks.find((candidate) => candidate.path === path);
	if (!track || track.keys.length === 0) return base[path];
	const keys = track.keys.map((key) => ({ t: key.t, v: keyValue(key, path, base) }));
	if (t <= keys[0].t) return keys[0].v;
	for (let i = 1; i < keys.length; i++) {
		if (t <= keys[i].t) {
			const span = keys[i].t - keys[i - 1].t || 1;
			const k = (t - keys[i - 1].t) / span;
			return keys[i - 1].v + (keys[i].v - keys[i - 1].v) * k;
		}
	}
	return keys[keys.length - 1].v;
}

/** Estado (opacidad, escala, posición, giro) de las pistas en el instante t (0 a 1). */
export function stateAt(
	tracks: WindowTrack[],
	t: number,
	base: PreviewState = REST_STATE,
): PreviewState {
	const state: PreviewState = {};
	for (const path of Object.keys(REST_STATE)) {
		state[path] = valueAt(tracks, path, t, base);
	}
	return state;
}

/** Todos los instantes (0 a 1) en que alguna pista tiene un keyframe. */
export function timesOf(tracks: WindowTrack[]): number[] {
	const set = new Set<number>([0, 1]);
	for (const track of tracks) for (const key of track.keys) set.add(key.t);
	return [...set].sort((a, b) => a - b);
}

/** Declaraciones CSS para un estado. Con `blur`, el desenfoque sigue a la opacidad. */
export function cssState(state: PreviewState, blur = false): string {
	const x = (state["transform.positionX"] / 10).toFixed(2);
	const y = (state["transform.positionY"] / 10).toFixed(2);
	const sx = state["transform.scaleX"].toFixed(3);
	const sy = state["transform.scaleY"].toFixed(3);
	const rot = state["transform.rotate"].toFixed(1);
	const opacity = Math.max(0, Math.min(1, state.opacity)).toFixed(3);
	const filter = blur ? `filter:blur(${((1 - state.opacity) * 7).toFixed(1)}px);` : "";
	return `opacity:${opacity};transform:translate(${x}%,${y}%) scale(${sx},${sy}) rotate(${rot}deg);${filter}`;
}

export function pct(value: number): string {
	return `${value.toFixed(2)}%`;
}

/**
 * Reglas base de las vistas previas "al pasar el mouse":
 * en reposo no hay animación (se ve el estado normal); con el mouse encima
 * o con foco de teclado corre la animación indicada en `--pv-name`.
 */
export const HOVER_PREVIEW_BASE_CSS = `.pv-layer{animation-name:none;animation-duration:var(--pv-dur,2.4s);animation-iteration-count:infinite;animation-timing-function:linear}
.pv-btn:hover .pv-layer,.pv-btn:focus-visible .pv-layer{animation-name:var(--pv-name);will-change:transform,opacity}
@media (prefers-reduced-motion: reduce){.pv-btn:hover .pv-layer,.pv-btn:focus-visible .pv-layer{animation-name:none}}`;
