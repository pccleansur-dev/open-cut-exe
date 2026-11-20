import { describe, expect, test } from "bun:test";
import type { GrayFrame } from "../../object-tracking/tracker";
import {
	computeStabilizationOffsets,
	estimateTranslation,
	type Offset,
} from "../stabilizer";

const W = 40;
const H = 40;

/**
 * Frame con textura pseudoaleatoria: a diferencia de una rampa lineal, da un
 * calce ÚNICO (una rampa sufre el "aperture problem" y es ambigua).
 */
function noiseFrame(): GrayFrame {
	const data = new Float32Array(W * H);
	for (let y = 0; y < H; y++) {
		for (let x = 0; x < W; x++) {
			data[y * W + x] = (x * 374761393 + y * 668265263) % 256;
		}
	}
	return { data, width: W, height: H };
}

/** Desplaza el contenido de un frame por (dx, dy); los bordes quedan en 0. */
function shiftFrame({
	frame,
	dx,
	dy,
}: {
	frame: GrayFrame;
	dx: number;
	dy: number;
}): GrayFrame {
	const data = new Float32Array(frame.width * frame.height);
	for (let y = 0; y < frame.height; y++) {
		for (let x = 0; x < frame.width; x++) {
			const sx = x - dx;
			const sy = y - dy;
			if (sx >= 0 && sx < frame.width && sy >= 0 && sy < frame.height) {
				data[y * frame.width + x] = frame.data[sy * frame.width + sx] ?? 0;
			}
		}
	}
	return { data, width: frame.width, height: frame.height };
}

function variance(values: number[]): number {
	const mean = values.reduce((a, b) => a + b, 0) / values.length;
	return values.reduce((a, b) => a + (b - mean) ** 2, 0) / values.length;
}

describe("estimateTranslation", () => {
	test("recupera un desplazamiento conocido", () => {
		const prev = noiseFrame();
		const cur = shiftFrame({ frame: prev, dx: 3, dy: -2 });

		const motion = estimateTranslation({
			prev,
			cur,
			searchRadius: 6,
			patchFraction: 0.5,
		});

		expect(motion.dx).toBe(3);
		expect(motion.dy).toBe(-2);
		expect(motion.score).toBeGreaterThan(0.99);
	});
});

describe("computeStabilizationOffsets", () => {
	test("sin movimiento, correcciones en cero", () => {
		const motions: Offset[] = Array.from({ length: 5 }, () => ({
			dx: 0,
			dy: 0,
		}));
		const offsets = computeStabilizationOffsets({ motions });
		for (const o of offsets) {
			expect(o.dx).toBe(0);
			expect(o.dy).toBe(0);
		}
	});

	test("suavizar reduce la varianza del temblor", () => {
		const jitter = [0, 6, -6, 6, -6, 6, -6, 0];
		const motions: Offset[] = jitter.map((dx) => ({ dx, dy: 0 }));
		const offsets = computeStabilizationOffsets({ motions, smoothingRadius: 3 });

		// Trayectoria original vs. estabilizada (original + corrección).
		let acc = 0;
		const traj: number[] = [];
		for (const m of motions) {
			acc += m.dx;
			traj.push(acc);
		}
		const stabilized = traj.map((t, i) => t + offsets[i].dx);

		expect(variance(stabilized)).toBeLessThan(variance(traj));
	});
});
