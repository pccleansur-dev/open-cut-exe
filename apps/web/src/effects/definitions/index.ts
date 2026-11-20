import { effectsRegistry } from "../registry";
import { blurEffectDefinition } from "./blur";
import { colorEffectDefinitions, rgbSplitEffectDefinition } from "./color";
import { stylizeEffectDefinitions } from "./stylize";

const defaultEffects = [
	blurEffectDefinition,
	...colorEffectDefinitions,
	rgbSplitEffectDefinition,
	...stylizeEffectDefinitions,
];

export function registerDefaultEffects(): void {
	for (const definition of defaultEffects) {
		if (effectsRegistry.has(definition.type)) {
			continue;
		}
		effectsRegistry.register({
			key: definition.type,
			definition,
		});
	}
}
