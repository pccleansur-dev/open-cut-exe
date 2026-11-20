import { describe, expect, test } from "bun:test";
import { rgbaToGray, trackRegion, type GrayFrame } from "../tracker";

const FRAME_W = 20;
const FRAME_H = 20;
const BLOCK = 4;

/** Crea un frame gris con un bloque brillante (255) en (blockX, blockY). */
function frameWithBlock({
	blockX,
	blockY,
}: {
	blockX: number;
	blockY: number;
}): GrayFrame {
	const data = new Float32Array(FRAME_W * FRAME_H);
	for (let y = 0; y < BLOCK; y++) {
		for (let x = 0; x < BLOCK; x++) {
			data[(blockY + y) * FRAME_W + (blockX + x)] = 255;
		}
	}
	return { data, width: FRAME_W, height: FRAME_H };
}

describe("rgbaToGray", () => {
	test("convierte blanco a 255 y negro a 0", () => {
		const data = new Uint8ClampedArray([
			255, 255, 255, 255, // blanco
			0, 0, 0, 255, // negro
		]);
		const gray = rgbaToGray({ data, width: 2, height: 1 });
		expect(Math.round(gray.data[0])).toBe(255);
		expect(Math.round(gray.data[1])).toBe(0);
	});
});

describe("trackRegion", () => {
	test("sigue un bloque que se desplaza entre frames", () => {
		const positions = [
			{ blockX: 2, blockY: 3 },
			{ blockX: 4, blockY: 4 },
			{ blockX: 6, blockY: 5 },
		];
		const frames = positions.map(frameWithBlock);

		const tracked = trackRegion({
			frames,
			initialBox: { x: 2, y: 3, w: BLOCK, h: BLOCK },
			searchRadius: 4,
		});

		expect(tracked).toHaveLength(3);
		for (let i = 0; i < positions.length; i++) {
			expect(tracked[i].x).toBe(positions[i].blockX);
			expect(tracked[i].y).toBe(positions[i].blockY);
			// calce exacto → puntaje máximo
			expect(tracked[i].score).toBeGreaterThan(0.99);
		}
	});

	test("devuelve vacío sin frames", () => {
		expect(
			trackRegion({ frames: [], initialBox: { x: 0, y: 0, w: 4, h: 4 } }),
		).toEqual([]);
	});
});
