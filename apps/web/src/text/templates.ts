import type { EditorCore } from "@/core";
import { buildTextElement } from "@/timeline/element-utils";
import { TICKS_PER_SECOND, roundMediaTime } from "@/wasm";
import { buildTextAnimations } from "./animations";

export interface TextTemplate {
	id: string;
	name: string;
	/** Texto que se inserta. */
	content: string;
	/** Estilo de la miniatura en el panel. */
	previewStyle: {
		color: string;
		background?: string;
		fontFamily: string;
		fontWeight?: string;
	};
	/** Posición vertical como fracción de la altura del lienzo (+ abajo, - arriba). */
	y: number;
	seconds: number;
	params: Record<string, string | number | boolean>;
	animation: { id: string; side: "in" | "out" | "both" };
}

const RED = "#E10600";

export const TEXT_TEMPLATES: TextTemplate[] = [
	{
		id: "impact-title",
		name: "Título impacto",
		content: "TÍTULO",
		previewStyle: { color: "#fff", background: "#111", fontFamily: "Impact" },
		y: 0.27,
		seconds: 3,
		params: {
			fontFamily: "Impact",
			fontSize: 6.2,
			color: "#ffffff",
			"background.enabled": true,
			"background.color": "#111111",
			"background.paddingX": 28,
			"background.paddingY": 20,
		},
		animation: { id: "pop", side: "both" },
	},
	{
		id: "red-bold",
		name: "Rojo potente",
		content: "SIN LÍMITES",
		previewStyle: { color: RED, fontFamily: "Impact" },
		y: 0,
		seconds: 3,
		params: { fontFamily: "Impact", fontSize: 8, color: RED },
		animation: { id: "zoom", side: "both" },
	},
	{
		id: "gold",
		name: "Dorado",
		content: "CAMPEÓN",
		previewStyle: { color: "#FFC400", fontFamily: "Impact" },
		y: -0.1,
		seconds: 3,
		params: { fontFamily: "Impact", fontSize: 8, color: "#FFC400", letterSpacing: 4 },
		animation: { id: "drop", side: "in" },
	},
	{
		id: "lower-third",
		name: "Lower third",
		content: "NOMBRE · CATEGORÍA",
		previewStyle: { color: "#fff", background: RED, fontFamily: "Arial", fontWeight: "bold" },
		y: 0.3,
		seconds: 4,
		params: {
			fontFamily: "Arial",
			fontWeight: "bold",
			fontSize: 2.8,
			color: "#ffffff",
			"background.enabled": true,
			"background.color": RED,
			"background.paddingX": 36,
			"background.paddingY": 20,
		},
		animation: { id: "slide-left", side: "both" },
	},
	{
		id: "subtitle",
		name: "Subtítulo",
		content: "Tu texto aquí",
		previewStyle: { color: "#fff", background: "#000", fontFamily: "Arial" },
		y: 0.38,
		seconds: 3,
		params: {
			fontFamily: "Arial",
			fontWeight: "bold",
			fontSize: 3.2,
			color: "#ffffff",
			"background.enabled": true,
			"background.color": "#000000",
			"background.paddingX": 24,
			"background.paddingY": 14,
		},
		animation: { id: "fade", side: "both" },
	},
	{
		id: "hit",
		name: "Golpe",
		content: "¡FUERZA!",
		previewStyle: { color: "#fff", fontFamily: "Impact" },
		y: 0,
		seconds: 2,
		params: { fontFamily: "Impact", fontSize: 8, color: "#ffffff" },
		animation: { id: "shake", side: "in" },
	},
	{
		id: "outline-bold",
		name: "Contorno",
		content: "CONTORNO",
		previewStyle: { color: "#fff", fontFamily: "Impact" },
		y: 0,
		seconds: 3,
		params: {
			fontFamily: "Impact",
			fontSize: 8,
			color: "#ffffff",
			"stroke.enabled": true,
			"stroke.color": RED,
			"stroke.width": 10,
			"shadow.enabled": true,
			"shadow.color": "#000000",
			"shadow.blur": 16,
			"shadow.offsetY": 10,
		},
		animation: { id: "pop", side: "both" },
	},
	{
		id: "soft-shadow",
		name: "Sombra suave",
		content: "Sombra suave",
		previewStyle: { color: "#fff", fontFamily: "Arial", fontWeight: "bold" },
		y: -0.1,
		seconds: 3,
		params: {
			fontFamily: "Arial",
			fontWeight: "bold",
			fontSize: 6,
			color: "#ffffff",
			"shadow.enabled": true,
			"shadow.color": "#000000",
			"shadow.blur": 26,
			"shadow.offsetY": 12,
		},
		animation: { id: "fade", side: "both" },
	},
	{
		id: "brand-tag",
		name: "Marca",
		content: "TU MARCA",
		previewStyle: { color: "#fff", background: RED, fontFamily: "Impact" },
		y: 0.45,
		seconds: 4,
		params: {
			fontFamily: "Impact",
			fontSize: 3,
			color: "#ffffff",
			letterSpacing: 3,
			"background.enabled": true,
			"background.color": RED,
			"background.paddingX": 26,
			"background.paddingY": 14,
		},
		animation: { id: "fade", side: "both" },
	},
];

/** Arma el elemento de una plantilla sin insertarlo. */
export function buildTextTemplateElement({
	editor,
	template,
	startSeconds,
	durationSeconds,
	content,
}: {
	editor: EditorCore;
	template: TextTemplate;
	/** Si no se indica, se inserta en la posición del cursor. */
	startSeconds?: number;
	durationSeconds?: number;
	/** Reemplaza el texto de la plantilla. */
	content?: string;
}) {
	const { canvasSize } = editor.project.getActive().settings;
	const duration = roundMediaTime({
		time: (durationSeconds ?? template.seconds) * TICKS_PER_SECOND,
	});
	const startTime =
		startSeconds === undefined
			? editor.playback.getCurrentTime()
			: roundMediaTime({ time: startSeconds * TICKS_PER_SECOND });

	const element = buildTextElement({
		raw: {
			name: template.name,
			duration,
			params: {
				content: content ?? template.content,
				"transform.positionY": Math.round(template.y * canvasSize.height),
				...template.params,
			} as never,
		},
		startTime,
	});

	const animations = buildTextAnimations({
		source: undefined,
		element: { duration, params: element.params as Record<string, unknown> },
		animationId: template.animation.id,
		side: template.animation.side,
		seconds: 0.4,
		ctx: { canvasWidth: canvasSize.width, canvasHeight: canvasSize.height },
	});

	return { ...element, ...(animations && { animations }) };
}

export function insertTextTemplate(
	options: Parameters<typeof buildTextTemplateElement>[0],
) {
	options.editor.timeline.insertElement({
		element: buildTextTemplateElement(options),
		placement: { mode: "auto" },
	});
}
