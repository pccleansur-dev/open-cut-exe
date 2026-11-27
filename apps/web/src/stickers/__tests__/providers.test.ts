import { describe, expect, test } from "bun:test";
import { EMOJIS, emojisProvider } from "../providers/emojis";
import { LABELS, labelSize, labelsProvider } from "../providers/labels";

describe("stickers incluidos", () => {
	test("no hay identificadores repetidos y todos tienen nombre", () => {
		for (const list of [EMOJIS, LABELS]) {
			expect(new Set(list.map((item) => item.value)).size).toBe(list.length);
			expect(list.every((item) => item.value && item.name)).toBe(true);
		}
	});

	test("se buscan en español, con o sin acentos", async () => {
		const found = await emojisProvider.search({ query: "corazón" });
		expect(found.items.length).toBeGreaterThan(5);
		expect((await labelsProvider.search({ query: "envio" })).items[0].id).toBe(
			"labels:envio-gratis",
		);
	});

	test("cada cartel genera una imagen con su tamaño", () => {
		for (const { value } of LABELS) {
			const url = labelsProvider.resolveUrl({ stickerId: `labels:${value}` });
			expect(url.startsWith("data:image/svg+xml")).toBe(true);
			expect(labelSize(value)?.width).toBeGreaterThan(0);
		}
	});
});
