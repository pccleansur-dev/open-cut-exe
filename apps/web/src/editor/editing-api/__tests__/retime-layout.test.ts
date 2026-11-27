import { describe, expect, test } from "bun:test";
import { layoutAfterRetime } from "../retime-layout";

const media = (id: string, start: number, duration: number) => ({ id, start, duration, isMedia: true });
const visual = (id: string, start: number, duration: number) => ({ id, start, duration, isMedia: false });

const tracks = [
	{ id: "main", elements: [media("clip", 100, 100), media("next", 200, 50)] },
	{ id: "text", elements: [visual("before", 0, 100), visual("sub", 120, 40), visual("after", 220, 30)] },
	{ id: "marca", elements: [visual("whole", 0, 300)] },
	{ id: "audio", elements: [media("music", 0, 300)] },
	{ id: "voice", elements: [media("v1", 100, 100), media("v2", 200, 50)] },
];

function run(newDuration: number) {
	return Object.fromEntries(
		layoutAfterRetime({ tracks, changedId: "clip", start: 100, oldDuration: 100, newDuration }).map(
			(change) => [change.elementId, [change.start, change.duration]],
		),
	);
}

describe("reacomodo por velocidad", () => {
	test("cámara lenta: estira lo que está encima y corre lo posterior", () => {
		expect(run(200)).toEqual({
			next: [300, 50],
			sub: [140, 80],
			after: [320, 30],
			whole: [0, 400],
			v2: [300, 50],
		});
	});

	test("cámara rápida: comprime sin pisar audio de la misma pista", () => {
		expect(run(50)).toEqual({
			next: [150, 50],
			sub: [110, 20],
			after: [170, 30],
			whole: [0, 250],
			// La voz de esa pista sigue durando 100: la siguiente no puede empezar antes.
		});
	});
});
