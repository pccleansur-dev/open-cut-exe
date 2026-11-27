import { EMOJI_SIZE } from "./providers/emojis";
import { labelSize } from "./providers/labels";
import { parseStickerId } from "./sticker-id";

export const STICKER_INTRINSIC_SIZE_FALLBACK = 200;

/** Tamaño de los stickers incluidos, sin tener que cargar la imagen. */
export function knownStickerSize(
	stickerId: string,
): { width: number; height: number } | null {
	const { providerId, providerValue } = parseStickerId({ stickerId });
	if (providerId === "emojis") return { width: EMOJI_SIZE, height: EMOJI_SIZE };
	if (providerId === "labels") return labelSize(providerValue);
	// Las banderas solo traen viewBox: el navegador no informa su tamaño real.
	if (providerId === "flags") return { width: 640, height: 480 };
	return null;
}
