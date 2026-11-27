import type { ParamDefinition, ParamValue, ParamValues } from "@/params";

const COLOR = /^(#([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})|rgba?\([\d\s.,%/]+\))$/i;

/**
 * Comprueba los parámetros que manda la IA contra sus definiciones, antes de tocar el
 * proyecto: un nombre o un valor inventado se rechaza en vez de guardarse.
 */
export function validateParams({
	definitions,
	params,
}: {
	definitions: readonly ParamDefinition[];
	params: ParamValues;
}): ParamValues {
	const result: ParamValues = {};
	for (const [key, value] of Object.entries(params)) {
		const definition = definitions.find((candidate) => candidate.key === key);
		if (!definition) {
			throw new Error(
				`Unknown param "${key}". Valid: ${definitions.map((d) => d.key).join(", ") || "none"}`,
			);
		}
		result[key] = validateValue({ definition, value });
	}
	return result;
}

function validateValue({
	definition,
	value,
}: {
	definition: ParamDefinition;
	value: ParamValue;
}): ParamValue {
	const fail = (expected: string) => {
		throw new Error(`Param "${definition.key}" expects ${expected}`);
	};
	switch (definition.type) {
		case "number": {
			const min = definition.min ?? Number.NEGATIVE_INFINITY;
			const max = definition.max ?? Number.POSITIVE_INFINITY;
			if (typeof value !== "number" || value < min || value > max) {
				fail(`a number between ${min} and ${max}`);
			}
			return value;
		}
		case "boolean":
			if (typeof value !== "boolean") fail("true or false");
			return value;
		case "color":
			if (typeof value !== "string" || !COLOR.test(value)) {
				fail('a color such as "#ff0000"');
			}
			return value;
		case "select": {
			const options = definition.options.map((option) => option.value);
			if (typeof value !== "string" || !options.includes(value)) {
				fail(`one of: ${options.join(", ")}`);
			}
			return value;
		}
		default:
			if (typeof value !== "string") fail("a string");
			return value;
	}
}
