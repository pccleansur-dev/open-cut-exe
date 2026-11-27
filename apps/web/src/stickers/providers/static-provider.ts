/** Proveedor para catálogos fijos incluidos en la app (sin red ni archivos externos). */
import { buildStickerId, parseStickerId } from "../sticker-id";
import type { StickerItem, StickerProvider } from "../types";

export interface StaticSticker {
	value: string;
	name: string;
	/** Palabras para buscar, en minúsculas y sin repetir el nombre. */
	keywords: string;
}

const DEFAULT_SEARCH_LIMIT = 100;

function normalize(text: string) {
	return text
		.normalize("NFD")
		.replace(/[̀-ͯ]/g, "")
		.toLowerCase()
		.trim();
}

export function createStaticProvider({
	id,
	stickers,
	url,
}: {
	id: string;
	stickers: readonly StaticSticker[];
	url: (value: string) => string;
}): StickerProvider {
	const toItem = (sticker: StaticSticker): StickerItem => ({
		id: buildStickerId({ providerId: id, providerValue: sticker.value }),
		provider: id,
		name: sticker.name,
		previewUrl: url(sticker.value),
		metadata: {},
	});

	return {
		id,
		async search({ query, options }) {
			const wanted = normalize(query);
			const found = stickers.filter((sticker) =>
				normalize(`${sticker.value} ${sticker.name} ${sticker.keywords}`).includes(
					wanted,
				),
			);
			const limit = options?.limit ?? DEFAULT_SEARCH_LIMIT;
			return {
				items: found.slice(0, limit).map(toItem),
				total: found.length,
				hasMore: found.length > limit,
			};
		},
		async browse({ options }) {
			const limit = options?.limit ?? stickers.length;
			const start = (Math.max(1, options?.page ?? 1) - 1) * limit;
			const hasMore = start + limit < stickers.length;
			return {
				sections: [
					{
						id: "all",
						items: stickers.slice(start, start + limit).map(toItem),
						hasMore,
						layout: "grid",
					},
				],
			};
		},
		resolveUrl({ stickerId }) {
			return url(parseStickerId({ stickerId }).providerValue);
		},
	};
}

export function svgDataUrl({
	width,
	height,
	body,
}: {
	width: number;
	height: number;
	body: string;
}): string {
	const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">${body}</svg>`;
	return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}
