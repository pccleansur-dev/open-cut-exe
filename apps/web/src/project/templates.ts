import type { EditorCore } from "@/core";
import { applyBrand, type BrandKit } from "@/brand/brand-kit";
import { TEXT_TEMPLATES, insertTextTemplate } from "@/text/templates";

/**
 * Plantillas de proyecto genéricas: un formato de lienzo más textos de ejemplo
 * ya animados que toman los colores y la tipografía del kit de marca.
 */

export interface ProjectTemplateElement {
	/** Id de una plantilla de texto (ver TEXT_TEMPLATES). */
	textTemplateId: string;
	startSeconds: number;
	durationSeconds: number;
	content?: string;
}

export interface ProjectTemplate {
	id: string;
	name: string;
	description: string;
	width: number;
	height: number;
	elements: ProjectTemplateElement[];
}

export const PROJECT_TEMPLATES: ProjectTemplate[] = [
	{
		id: "vertical-title",
		name: "Reel con título",
		description: "Vertical 9:16 con título, subtítulo y marca",
		width: 1080,
		height: 1920,
		elements: [
			{ textTemplateId: "impact-title", startSeconds: 0.5, durationSeconds: 3, content: "TÍTULO" },
			{ textTemplateId: "subtitle", startSeconds: 1, durationSeconds: 3, content: "Tu texto aquí" },
			{ textTemplateId: "brand-tag", startSeconds: 0.3, durationSeconds: 4.5 },
		],
	},
	{
		id: "vertical-promo",
		name: "Promo con presentación",
		description: "Vertical 9:16 con presentación y llamada a la acción",
		width: 1080,
		height: 1920,
		elements: [
			{ textTemplateId: "lower-third", startSeconds: 0.6, durationSeconds: 4, content: "NOMBRE · CARGO" },
			{ textTemplateId: "red-bold", startSeconds: 5, durationSeconds: 3, content: "OFERTA" },
			{ textTemplateId: "brand-tag", startSeconds: 0.3, durationSeconds: 7.5 },
		],
	},
	{
		id: "landscape-title",
		name: "Video horizontal",
		description: "Horizontal 16:9 con título y presentación",
		width: 1920,
		height: 1080,
		elements: [
			{ textTemplateId: "impact-title", startSeconds: 0.5, durationSeconds: 3, content: "TÍTULO" },
			{ textTemplateId: "lower-third", startSeconds: 1.5, durationSeconds: 4, content: "NOMBRE · CARGO" },
			{ textTemplateId: "brand-tag", startSeconds: 0.3, durationSeconds: 5 },
		],
	},
	{
		id: "square-post",
		name: "Publicación cuadrada",
		description: "Cuadrado 1:1 para el feed",
		width: 1080,
		height: 1080,
		elements: [
			{ textTemplateId: "impact-title", startSeconds: 0.5, durationSeconds: 3, content: "TÍTULO" },
			{ textTemplateId: "subtitle", startSeconds: 1, durationSeconds: 3, content: "Tu texto aquí" },
			{ textTemplateId: "brand-tag", startSeconds: 0.3, durationSeconds: 4.5 },
		],
	},
	{
		id: "vertical-blank",
		name: "Vertical vacío",
		description: "Lienzo 9:16 sin elementos",
		width: 1080,
		height: 1920,
		elements: [],
	},
	{
		id: "landscape-blank",
		name: "Horizontal vacío",
		description: "Lienzo 16:9 sin elementos",
		width: 1920,
		height: 1080,
		elements: [],
	},
];

/** Crea un proyecto nuevo con el formato y los textos de la plantilla. Devuelve su id. */
export async function createProjectFromTemplate({
	editor,
	template,
	brand,
}: {
	editor: EditorCore;
	template: ProjectTemplate;
	brand: BrandKit;
}): Promise<string> {
	const projectId = await editor.project.createNewProject({ name: template.name });
	const canvasSize = { width: template.width, height: template.height };
	await editor.project.updateSettings({
		settings: { canvasSize, canvasSizeMode: "preset", originalCanvasSize: canvasSize },
		pushHistory: false,
	});

	for (const element of template.elements) {
		const textTemplate = TEXT_TEMPLATES.find((item) => item.id === element.textTemplateId);
		if (!textTemplate) continue;
		insertTextTemplate({
			editor,
			template: applyBrand(textTemplate, brand),
			startSeconds: element.startSeconds,
			durationSeconds: element.durationSeconds,
			content: element.content,
		});
	}

	// Se fuerza el guardado y se espera un instante para que el editor abra el proyecto ya completo.
	editor.save.markDirty({ force: true });
	await new Promise((resolve) => setTimeout(resolve, 1500));
	return projectId;
}
