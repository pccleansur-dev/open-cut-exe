import {
	HOVER_PREVIEW_BASE_CSS,
	PREVIEW_CANVAS,
	REST_STATE,
	cssState,
	pct,
	stateAt,
	timesOf,
} from "@/animation/preview-css";
import { reverseTracks, type WindowTrack } from "@/animation/window-keys";
import { TEXT_ANIMATIONS } from "./animations";
import { TEXT_TEMPLATES } from "./templates";

// Fases del bucle (% de la animación): entrada, pausa y salida.
const IN_START = 8;
const IN_SPAN = 20;
const OUT_START = 68;
const OUT_SPAN = 20;

function buildKeyframes({
	name,
	tracks,
	withOut,
}: {
	name: string;
	tracks: WindowTrack[];
	withOut: boolean;
}): string {
	const hidden = stateAt(tracks, 0);
	const frames: string[] = [`0%{${cssState(hidden)}}`, `${pct(IN_START)}{${cssState(hidden)}}`];
	for (const t of timesOf(tracks)) {
		frames.push(`${pct(IN_START + t * IN_SPAN)}{${cssState(stateAt(tracks, t))}}`);
	}
	frames.push(`${pct(OUT_START)}{${cssState(REST_STATE)}}`);
	if (withOut) {
		const reversed = reverseTracks(tracks);
		for (const t of timesOf(reversed)) {
			frames.push(`${pct(OUT_START + t * OUT_SPAN)}{${cssState(stateAt(reversed, t))}}`);
		}
		frames.push(`100%{${cssState(stateAt(reversed, 1))}}`);
	} else {
		frames.push(`100%{${cssState(REST_STATE)}}`);
	}
	return `@keyframes ${name}{${frames.join("")}}`;
}

/** CSS con las animaciones de vista previa de las animaciones y plantillas de texto. */
export const TEXT_PREVIEW_CSS = `${[
	...TEXT_ANIMATIONS.map((animation) =>
		buildKeyframes({
			name: `pv-ta-${animation.id}`,
			tracks: animation.tracks(PREVIEW_CANVAS),
			withOut: true,
		}),
	),
	...TEXT_TEMPLATES.flatMap((template) => {
		const animation = TEXT_ANIMATIONS.find((candidate) => candidate.id === template.animation.id);
		if (!animation) return [];
		return [
			buildKeyframes({
				name: `pv-tpl-${template.id}`,
				tracks: animation.tracks(PREVIEW_CANVAS),
				withOut: template.animation.side !== "in",
			}),
		];
	}),
].join("")}
${HOVER_PREVIEW_BASE_CSS}`;
