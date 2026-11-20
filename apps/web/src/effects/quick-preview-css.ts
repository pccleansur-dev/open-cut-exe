import {
	HOVER_PREVIEW_BASE_CSS,
	PREVIEW_CANVAS,
	cssState,
	pct,
	stateAt,
	timesOf,
} from "@/animation/preview-css";
import { QUICK_EFFECTS } from "./quick-effects";

/** Duración del bucle de la vista previa, en segundos. */
export const QUICK_PREVIEW_SECONDS = 2;

/**
 * En una miniatura el movimiento real sería casi invisible, así que cada
 * efecto se exagera lo justo para que se entienda qué hace.
 */
const PREVIEW_INTENSITY: Record<string, number> = {
	pulse: 2.5,
	shake: 6,
	"slow-zoom-in": 1.6,
	"slow-zoom-out": 1.6,
	float: 5,
	sway: 3,
	glitch: 3,
};

function buildKeyframes(id: string): string {
	const definition = QUICK_EFFECTS.find((effect) => effect.id === id);
	if (!definition) return "";
	const tracks = definition.build({
		...PREVIEW_CANVAS,
		seconds: QUICK_PREVIEW_SECONDS,
		bpm: 140,
		intensity: PREVIEW_INTENSITY[id] ?? 2,
	});
	if (tracks.length === 0) return "";

	const frames = timesOf(tracks).map(
		(t) => `${pct(t * 100)}{${cssState(stateAt(tracks, t))}}`,
	);
	return `@keyframes pv-fx-${id}{${frames.join("")}}`;
}

/** CSS con las animaciones de vista previa de los efectos rápidos. */
export const QUICK_PREVIEW_CSS = `${QUICK_EFFECTS.map((effect) => buildKeyframes(effect.id)).join("")}
${HOVER_PREVIEW_BASE_CSS}`;
