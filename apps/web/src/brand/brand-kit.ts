import { useCallback, useEffect, useState } from "react";
import type { TextTemplate } from "@/text/templates";

/**
 * Kit de marca: colores, tipografía y nombre que cada usuario define una vez
 * y que las plantillas de texto y de proyecto aplican automáticamente.
 * Se guarda en el navegador (localStorage); no depende de ningún cliente.
 */

export interface BrandKit {
	name: string;
	primary: string;
	accent: string;
	font: string;
}

export const DEFAULT_BRAND_KIT: BrandKit = {
	name: "",
	primary: "#E10600",
	accent: "#FFC400",
	font: "Impact",
};

export const BRAND_FONTS = [
	"Impact",
	"Arial",
	"Arial Black",
	"Georgia",
	"Verdana",
	"Trebuchet MS",
	"Courier New",
];

const STORAGE_KEY = "opencut-brand-kit";
const CHANGE_EVENT = "opencut-brand-kit-change";

// Valores con los que están escritas las plantillas: son los que se sustituyen.
const TEMPLATE_PRIMARY = "#e10600";
const TEMPLATE_ACCENT = "#ffc400";
const TEMPLATE_FONT = "Impact";

export function loadBrandKit(): BrandKit {
	if (typeof window === "undefined") return DEFAULT_BRAND_KIT;
	try {
		const raw = window.localStorage.getItem(STORAGE_KEY);
		return raw ? { ...DEFAULT_BRAND_KIT, ...JSON.parse(raw) } : DEFAULT_BRAND_KIT;
	} catch {
		return DEFAULT_BRAND_KIT;
	}
}

function saveBrandKit(kit: BrandKit): void {
	try {
		window.localStorage.setItem(STORAGE_KEY, JSON.stringify(kit));
	} catch {
		// Sin almacenamiento (modo privado, etc.): el kit solo vale en esta sesión.
	}
	window.dispatchEvent(new Event(CHANGE_EVENT));
}

export function useBrandKit() {
	const [brand, setBrand] = useState<BrandKit>(DEFAULT_BRAND_KIT);

	useEffect(() => {
		setBrand(loadBrandKit());
		const refresh = () => setBrand(loadBrandKit());
		window.addEventListener(CHANGE_EVENT, refresh);
		window.addEventListener("storage", refresh);
		return () => {
			window.removeEventListener(CHANGE_EVENT, refresh);
			window.removeEventListener("storage", refresh);
		};
	}, []);

	const update = useCallback((patch: Partial<BrandKit>) => {
		saveBrandKit({ ...loadBrandKit(), ...patch });
	}, []);
	const reset = useCallback(() => saveBrandKit(DEFAULT_BRAND_KIT), []);

	return { brand, update, reset };
}

function swapColor(value: unknown, brand: BrandKit): unknown {
	if (typeof value !== "string") return value;
	const lower = value.toLowerCase();
	if (lower === TEMPLATE_PRIMARY) return brand.primary;
	if (lower === TEMPLATE_ACCENT) return brand.accent;
	return value;
}

/** Devuelve la plantilla con los colores, la tipografía y el nombre del kit de marca. */
export function applyBrand(template: TextTemplate, brand: BrandKit): TextTemplate {
	const params = Object.fromEntries(
		Object.entries(template.params).map(([key, value]) => [
			key,
			key === "fontFamily" && value === TEMPLATE_FONT ? brand.font : swapColor(value, brand),
		]),
	) as TextTemplate["params"];

	const preview = template.previewStyle;
	return {
		...template,
		content:
			template.id === "brand-tag" && brand.name.trim()
				? brand.name.trim().toUpperCase()
				: template.content,
		params,
		previewStyle: {
			...preview,
			color: swapColor(preview.color, brand) as string,
			background: swapColor(preview.background, brand) as string | undefined,
			fontFamily: preview.fontFamily === TEMPLATE_FONT ? brand.font : preview.fontFamily,
		},
	};
}
