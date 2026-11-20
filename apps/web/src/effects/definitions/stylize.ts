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

export const stylizeEffectDefinitions: EffectDefinition[] = [
	glowEffectDefinition,
	pixelateEffectDefinition,
	vhsEffectDefinition,
];
