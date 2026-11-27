import { describe, expect, test } from "bun:test";
import { findSilences, mergeRanges } from "../ranges";

const RATE = 16000;

function audio(parts: Array<[seconds: number, volume: number]>) {
	const samples: number[] = [];
	for (const [seconds, volume] of parts) {
		for (let i = 0; i < seconds * RATE; i++) {
			samples.push(Math.sin(i / 5) * volume);
		}
	}
	return Float32Array.from(samples);
}

describe("tramos", () => {
	test("encuentra pausas largas y deja aire a los lados", () => {
		const samples = audio([[1, 0.5], [2, 0], [1, 0.5], [0.3, 0], [1, 0.5], [1, 0]]);
		expect(findSilences({ samples, sampleRate: RATE })).toEqual([
			{ fromSeconds: 1.1, toSeconds: 2.9 },
			{ fromSeconds: 5.4, toSeconds: 6.3 },
		]);
	});

	test("une los tramos que se pisan y los ordena de atrás hacia adelante", () => {
		expect(
			mergeRanges([
				{ fromSeconds: 1, toSeconds: 2 },
				{ fromSeconds: 8, toSeconds: 9 },
				{ fromSeconds: 1.5, toSeconds: 3 },
			]),
		).toEqual([
			{ fromSeconds: 8, toSeconds: 9 },
			{ fromSeconds: 1, toSeconds: 3 },
		]);
		expect(() => mergeRanges([{ fromSeconds: 2, toSeconds: 2 }])).toThrow();
	});
});
