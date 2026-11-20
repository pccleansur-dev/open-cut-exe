import {
	TRANSITIONS,
	type TransitionDefinition,
	type TransitionTrack,
} from "./definitions";

/**
 * Genera, a partir de la propia definición de cada transición, una mini
 * animación CSS en bucle (clip A sale, clip B entra, y vuelta). Así la vista
 * previa del botón siempre coincide con lo que la transición hace de verdad.
 */

const LOOP_SECONDS = 2.8;
// Fases del bucle, en % de la animación.
const OUT_START = 32;
const HALF = 8; // cada lado (salida / entrada) dura 8 %
const OUT_END = OUT_START + HALF; // 40
const IN_END = OUT_END + HALF; // 48
const BACK_OUT_START = 84;
const BACK_OUT_END = BACK_OUT_START + HALF; // 92 (la entrada de vuelta llega a 100)

// Lienzo ficticio de 1000 x 1000: así 1 px de posición = 0,1 % del cuadro.
const CTX = { canvasWidth: 1000, canvasHeight: 1000 };

const REST: Record<string, number> = {
	opacity: 1,
	"transform.scaleX": 1,
	"transform.scaleY": 1,
	"transform.positionX": 0,
	"transform.positionY": 0,
	"transform.rotate": 0,
};

type State = Record<string, number>;

function valueAt(tracks: TransitionTrack[], path: string, t: number): number {
	const track = tracks.find((candidate) => candidate.path === path);
	if (!track) return REST[path];
	const keys = track.keys.map((key) => ({
		t: key.t,
		v: key.v === "rest" ? REST[path] : key.v,
	}));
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

function stateAt(tracks: TransitionTrack[], t: number): State {
	const state: State = {};
	for (const path of Object.keys(REST)) state[path] = valueAt(tracks, path, t);
	return state;
}

function timesOf(tracks: TransitionTrack[]): number[] {
	const set = new Set<number>([0, 1]);
	for (const track of tracks) for (const key of track.keys) set.add(key.t);
	return [...set].sort((a, b) => a - b);
}

function css(state: State, blur: boolean): string {
	const x = (state["transform.positionX"] / 10).toFixed(2);
	const y = (state["transform.positionY"] / 10).toFixed(2);
	const sx = state["transform.scaleX"].toFixed(3);
	const sy = state["transform.scaleY"].toFixed(3);
	const rot = state["transform.rotate"].toFixed(1);
	const opacity = Math.max(0, Math.min(1, state.opacity)).toFixed(3);
	const filter = blur ? `filter:blur(${((1 - state.opacity) * 7).toFixed(1)}px);` : "";
	return `opacity:${opacity};transform:translate(${x}%,${y}%) scale(${sx},${sy}) rotate(${rot}deg);${filter}`;
}

function buildKeyframes(definition: TransitionDefinition): string {
	const outTracks = definition.out(CTX);
	const inTracks = definition.in(CTX);
	const blur = Boolean(definition.blur);
	const pct = (value: number) => `${value.toFixed(2)}%`;

	const restState = stateAt([], 0);
	const outEnd = stateAt(outTracks, 1);
	const inStart = stateAt(inTracks, 0);

	// Capa A: visible, sale, queda oculta y vuelve a entrar al final del bucle.
	const a: string[] = [`0%{${css(restState, blur)}}`, `${pct(OUT_START)}{${css(restState, blur)}}`];
	for (const t of timesOf(outTracks)) {
		a.push(`${pct(OUT_START + t * HALF)}{${css(stateAt(outTracks, t), blur)}}`);
	}
	a.push(`${pct(BACK_OUT_END - 0.1)}{${css(outEnd, blur)}}`);
	for (const t of timesOf(inTracks)) {
		a.push(`${pct(BACK_OUT_END + t * HALF)}{${css(stateAt(inTracks, t), blur)}}`);
	}

	// Capa B: oculta, entra, queda visible y sale al final del bucle.
	const b: string[] = [`0%{${css(inStart, blur)}}`, `${pct(OUT_END - 0.1)}{${css(inStart, blur)}}`];
	for (const t of timesOf(inTracks)) {
		b.push(`${pct(OUT_END + t * HALF)}{${css(stateAt(inTracks, t), blur)}}`);
	}
	b.push(`${pct(BACK_OUT_START)}{${css(restState, blur)}}`);
	for (const t of timesOf(outTracks)) {
		b.push(`${pct(BACK_OUT_START + t * HALF)}{${css(stateAt(outTracks, t), blur)}}`);
	}
	b.push(`100%{${css(outEnd, blur)}}`);

	return `@keyframes trp-${definition.id}-a{${a.join("")}}@keyframes trp-${definition.id}-b{${b.join("")}}`;
}

/** CSS completo con todas las animaciones de vista previa. */
export const TRANSITION_PREVIEW_CSS = `${TRANSITIONS.map(buildKeyframes).join("")}
.trp-layer{animation-name:none;animation-duration:${LOOP_SECONDS}s;animation-iteration-count:infinite;animation-timing-function:linear}
.trp-layer-b{opacity:0}
.trp-btn:hover .trp-layer,.trp-btn:focus-visible .trp-layer{animation-name:var(--trp-name);will-change:transform,opacity}
@media (prefers-reduced-motion: reduce){.trp-btn:hover .trp-layer,.trp-btn:focus-visible .trp-layer{animation-name:none}}`;
