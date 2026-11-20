import type { EffectDefinition } from "@/effects/types";
import type { ParamDefinition, ParamValues } from "@/params";

/** Efectos de estilo con shader propio: resplandor, pixelado y VHS. */

function numberParam(
	key: string,
	label: string,
	defaultValue: number,
	min: number,
	max: number,
): ParamDefinition {
	return { key, label, type: "number", default: defaultValue, min, max, step: 1 } as ParamDefinition;
}

function read(params: ParamValues, key: string): number {
	const raw = (params as Record<string, unknown>)[key];
	const value = typeof raw === "number" ? raw : Number.parseFloat(String(raw));
	return Number.isFinite(value) ? value : 0;
}

// Los tamaños en píxeles se escalan al ancho para verse igual a cualquier resolución.
const scaleToWidth = (width: number) => width / 1080;

export const glowEffectDefinition: EffectDefinition = {
	type: "glow",
	name: "Resplandor",
	keywords: ["glow", "bloom", "brillo", "luz"],
	params: [
		numberParam("intensity", "Intensidad", 60, 0, 200),
		numberParam("radius", "Radio (px)", 18, 1, 80),
		numberParam("threshold", "Umbral", 40, 0, 100),
	],
	renderer: {
		passes: [
			{
				shader: "glow",
				uniforms: ({ effectParams, width }) => ({
					u_intensity: read(effectParams, "intensity") / 100,
					u_radius: read(effectParams, "radius") * scaleToWidth(width),
					u_threshold: read(effectParams, "threshold") / 100,
				}),
			},
		],
	},
};

export const pixelateEffectDefinition: EffectDefinition = {
	type: "pixelate",
	name: "Pixelado",
	keywords: ["pixel", "mosaic", "mosaico", "retro"],
	params: [numberParam("size", "Tamaño del bloque (px)", 14, 2, 120)],
	renderer: {
		passes: [
			{
				shader: "pixelate",
				uniforms: ({ effectParams, width }) => ({
					u_size: Math.max(1, read(effectParams, "size") * scaleToWidth(width)),
				}),
			},
		],
	},
};

export const vhsEffectDefinition: EffectDefinition = {
	type: "vhs",
	name: "VHS",
	keywords: ["vhs", "retro", "scanlines", "analog", "cinta"],
	params: [
		numberParam("scanlines", "Líneas de barrido", 60, 0, 100),
		numberParam("offset", "Desfase de color (px)", 5, 0, 40),
		numberParam("noise", "Ruido", 30, 0, 100),
	],
	renderer: {
		passes: [
			{
				shader: "vhs",
				uniforms: ({ effectParams, width }) => ({
					u_scanlines: read(effectParams, "scanlines") / 100,
					u_offset: read(effectParams, "offset") * scaleToWidth(width),
					u_noise: read(effectParams, "noise") / 100,
				}),
			},
		],
	},
};

function hexToRgb01(hex: string): [number, number, number] {
	const clean = hex.replace("#", "").slice(0, 6).padEnd(6, "0");
	const value = Number.parseInt(clean, 16);
	return [((value >> 16) & 255) / 255, ((value >> 8) & 255) / 255, (value & 255) / 255];
}

export const chromaKeyEffectDefinition: EffectDefinition = {
	type: "chroma-key",
	name: "Croma",
	keywords: ["chroma", "key", "green screen", "pantalla verde", "croma"],
	params: [
		{ key: "keyColor", label: "Color a quitar", type: "color", default: "#00FF00" } as ParamDefinition,
		numberParam("tolerance", "Tolerancia", 35, 0, 100),
		numberParam("softness", "Suavidad del borde", 15, 0, 100),
	],
	renderer: {
		passes: [
			{
				shader: "chroma-key",
				uniforms: ({ effectParams }) => {
					const raw = (effectParams as Record<string, unknown>).keyColor;
					const [r, g, b] = hexToRgb01(typeof raw === "string" ? raw : "#00FF00");
					return {
						u_key_r: r,
						u_key_g: g,
						u_key_b: b,
						u_tolerance: (read(effectParams, "tolerance") / 100) * 0.5,
						u_softness: (read(effectParams, "softness") / 100) * 0.3,
					};
				},
			},
		],
	},
};

export const mirrorEffectDefinition: EffectDefinition = {
	type: "mirror",
	name: "Espejo",
	keywords: ["mirror", "espejo", "simetria", "flip"],
	params: [numberParam("mode", "Modo (0 horizontal, 1 vertical, 2 ambos)", 0, 0, 2)],
	renderer: {
		passes: [
			{
				shader: "mirror",
				uniforms: ({ effectParams }) => ({
					u_mode: Math.round(read(effectParams, "mode")),
				}),
			},
		],
	},
};

export const invertEffectDefinition: EffectDefinition = {
	type: "invert",
	name: "Invertir colores",
	keywords: ["invert", "negativo", "invertir"],
	params: [numberParam("amount", "Cantidad", 100, 0, 100)],
	renderer: {
		passes: [
			{
				shader: "invert",
				uniforms: ({ effectParams }) => ({
					u_amount: read(effectParams, "amount") / 100,
				}),
			},
		],
	},
};

export const stylizeEffectDefinitions: EffectDefinition[] = [
	chromaKeyEffectDefinition,
	mirrorEffectDefinition,
	invertEffectDefinition,
	glowEffectDefinition,
	pixelateEffectDefinition,
	vhsEffectDefinition,
];
