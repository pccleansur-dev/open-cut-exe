import type { EffectDefinition } from "@/effects/types";
import type { ParamDefinition, ParamValues } from "@/params";

export const COLOR_ADJUST_SHADER = "color-adjust";
export const RGB_SPLIT_SHADER = "rgb-split";

interface ColorLook {
	brightness: number;
	contrast: number;
	saturation: number;
	temperature: number;
	tint: number;
	vignette: number;
}

const NEUTRAL: ColorLook = {
	brightness: 0,
	contrast: 0,
	saturation: 0,
	temperature: 0,
	tint: 0,
	vignette: 0,
};

function numberParam(
	key: keyof ColorLook,
	label: string,
	defaultValue: number,
	min: number,
	max: number,
): ParamDefinition {
	return {
		key,
		label,
		type: "number",
		default: defaultValue,
		min,
		max,
		step: 1,
	} as ParamDefinition;
}

function readNumber(params: ParamValues, key: string): number {
	const raw = (params as Record<string, unknown>)[key];
	const value = typeof raw === "number" ? raw : Number.parseFloat(String(raw));
	return Number.isFinite(value) ? value : 0;
}

/** Cada "look" comparte el mismo shader; solo cambian sus valores de partida. */
function colorLook({
	type,
	name,
	keywords,
	look,
}: {
	type: string;
	name: string;
	keywords: string[];
	look: Partial<ColorLook>;
}): EffectDefinition {
	const values = { ...NEUTRAL, ...look };
	return {
		type,
		name,
		keywords: ["color", "filter", ...keywords],
		params: [
			numberParam("brightness", "Brillo", values.brightness, -100, 100),
			numberParam("contrast", "Contraste", values.contrast, -100, 100),
			numberParam("saturation", "Saturación", values.saturation, -100, 100),
			numberParam("temperature", "Temperatura", values.temperature, -100, 100),
			numberParam("tint", "Tinte", values.tint, -100, 100),
			numberParam("vignette", "Viñeta", values.vignette, 0, 100),
		],
		renderer: {
			passes: [
				{
					shader: COLOR_ADJUST_SHADER,
					uniforms: ({ effectParams }) => ({
						u_brightness: (readNumber(effectParams, "brightness") / 100) * 0.5,
						u_contrast: 1 + readNumber(effectParams, "contrast") / 100,
						u_saturation: Math.max(0, 1 + readNumber(effectParams, "saturation") / 100),
						u_temperature: readNumber(effectParams, "temperature") / 100,
						u_tint: readNumber(effectParams, "tint") / 100,
						u_vignette: Math.min(1, Math.max(0, readNumber(effectParams, "vignette") / 100)),
					}),
				},
			],
		},
	};
}

export const colorEffectDefinitions: EffectDefinition[] = [
	colorLook({ type: "color-adjust", name: "Color", keywords: ["adjust", "brillo"], look: {} }),
	colorLook({
		type: "look-cine",
		name: "Cine",
		keywords: ["cinema", "movie"],
		look: { contrast: 22, saturation: -12, temperature: 10, tint: -4, vignette: 40, brightness: -4 },
	}),
	colorLook({
		type: "look-sport",
		name: "Deportivo",
		keywords: ["sport", "energy"],
		look: { contrast: 35, saturation: 32, vignette: 22, brightness: 2 },
	}),
	colorLook({
		type: "look-dramatic",
		name: "Dramático",
		keywords: ["dark", "drama"],
		look: { contrast: 52, saturation: -22, brightness: -10, vignette: 62 },
	}),
	colorLook({
		type: "look-bw",
		name: "Blanco y negro",
		keywords: ["black", "white", "mono"],
		look: { saturation: -100, contrast: 28, vignette: 35 },
	}),
	colorLook({
		type: "look-warm",
		name: "Cálido",
		keywords: ["warm", "sunset"],
		look: { temperature: 42, saturation: 10, contrast: 8 },
	}),
	colorLook({
		type: "look-cool",
		name: "Frío",
		keywords: ["cold", "cool"],
		look: { temperature: -42, saturation: 5, contrast: 10 },
	}),
	colorLook({
		type: "look-vintage",
		name: "Vintage",
		keywords: ["retro", "old"],
		look: { saturation: -32, temperature: 28, contrast: -8, vignette: 55, brightness: 5 },
	}),
];

export const rgbSplitEffectDefinition: EffectDefinition = {
	type: "rgb-split",
	name: "Aberración RGB",
	keywords: ["glitch", "chromatic", "rgb", "aberration"],
	params: [
		{
			key: "amount",
			label: "Separación (px)",
			type: "number",
			default: 10,
			min: 0,
			max: 60,
			step: 1,
		} as ParamDefinition,
		{
			key: "angle",
			label: "Ángulo (°)",
			type: "number",
			default: 0,
			min: 0,
			max: 360,
			step: 5,
		} as ParamDefinition,
	],
	renderer: {
		passes: [
			{
				shader: RGB_SPLIT_SHADER,
				uniforms: ({ effectParams, width }) => ({
					// La separación se escala con el ancho para verse igual a cualquier resolución.
					u_amount: readNumber(effectParams, "amount") * (width / 1080),
					u_angle: (readNumber(effectParams, "angle") * Math.PI) / 180,
				}),
			},
		],
	},
};
