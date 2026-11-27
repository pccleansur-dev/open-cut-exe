import { describe, expect, test } from "bun:test";
import type { ParamDefinition } from "@/params";
import { validateParams } from "../validate-params";

const definitions = [
	{ key: "fontSize", label: "", type: "number", default: 15, min: 1 },
	{ key: "color", label: "", type: "color", default: "#fff" },
	{ key: "stroke.enabled", label: "", type: "boolean", default: false },
	{
		key: "textAlign",
		label: "",
		type: "select",
		default: "center",
		options: [{ value: "left", label: "" }],
	},
] as ParamDefinition[];

describe("parámetros de la IA", () => {
	test("acepta valores válidos", () => {
		const params = { fontSize: 20, color: "#E10600", "stroke.enabled": true, textAlign: "left" };
		expect(validateParams({ definitions, params })).toEqual(params);
	});

	test("rechaza nombres y valores inventados", () => {
		for (const params of [
			{ tamaño: 3 },
			{ fontSize: 0 },
			{ fontSize: "20" },
			{ color: "rojo" },
			{ "stroke.enabled": "si" },
			{ textAlign: "justify" },
		]) {
			expect(() => validateParams({ definitions, params: params as never })).toThrow();
		}
	});
});
