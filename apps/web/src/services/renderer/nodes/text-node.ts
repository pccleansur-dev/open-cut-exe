import { BaseNode } from "./base-node";
import type { TextElement } from "@/timeline";
import type { EffectPass } from "@/effects/types";
import type { BlendMode, Transform } from "@/rendering";
import {
	drawMeasuredTextLayout,
	type TextShadowStyle,
	type TextStrokeStyle,
} from "@/text/primitives";
import type { MeasuredTextElement } from "@/text/measure-element";

export type TextNodeParams = TextElement & {
	transform: Transform;
	opacity: number;
	blendMode?: BlendMode;
	canvasCenter: { x: number; y: number };
	canvasHeight: number;
	textBaseline?: CanvasTextBaseline;
};

export interface ResolvedTextNodeState {
	transform: Transform;
	opacity: number;
	textColor: string;
	backgroundColor: string;
	effectPasses: EffectPass[][];
	measuredText: MeasuredTextElement;
}

export class TextNode extends BaseNode<TextNodeParams, ResolvedTextNodeState> {}

// Los valores de contorno y sombra se guardan en píxeles sobre un lienzo de 1080 de alto
// y se escalan a la altura real del lienzo.
const STYLE_REFERENCE_HEIGHT = 1080;

function readTextStroke(node: TextNode): TextStrokeStyle | null {
	const params = node.params.params as Record<string, unknown>;
	if (params["stroke.enabled"] !== true) return null;
	const scale = node.params.canvasHeight / STYLE_REFERENCE_HEIGHT;
	return {
		color: typeof params["stroke.color"] === "string" ? params["stroke.color"] : "#000000",
		width: Number(params["stroke.width"] ?? 4) * scale,
	};
}

function readTextShadow(node: TextNode): TextShadowStyle | null {
	const params = node.params.params as Record<string, unknown>;
	if (params["shadow.enabled"] !== true) return null;
	const scale = node.params.canvasHeight / STYLE_REFERENCE_HEIGHT;
	return {
		color: typeof params["shadow.color"] === "string" ? params["shadow.color"] : "#000000",
		blur: Number(params["shadow.blur"] ?? 12) * scale,
		offsetX: Number(params["shadow.offsetX"] ?? 0) * scale,
		offsetY: Number(params["shadow.offsetY"] ?? 6) * scale,
	};
}

export function renderTextToContext({
	node,
	ctx,
}: {
	node: TextNode;
	ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;
}): void {
	const resolved = node.resolved;
	if (!resolved) {
		return;
	}

	const x = resolved.transform.position.x + node.params.canvasCenter.x;
	const y = resolved.transform.position.y + node.params.canvasCenter.y;
	const baseline = node.params.textBaseline ?? "middle";

	ctx.save();
	ctx.translate(x, y);
	ctx.scale(resolved.transform.scaleX, resolved.transform.scaleY);
	if (resolved.transform.rotate) {
		ctx.rotate((resolved.transform.rotate * Math.PI) / 180);
	}

	drawMeasuredTextLayout({
		ctx,
		layout: resolved.measuredText,
		textColor: resolved.textColor,
		background: resolved.measuredText.resolvedBackground,
		backgroundColor: resolved.backgroundColor,
		textBaseline: baseline,
		stroke: readTextStroke(node),
		shadow: readTextShadow(node),
	});

	ctx.restore();
}
