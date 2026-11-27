import { z } from "zod";

const id = z.string().min(1).max(128);
const seconds = z.number().min(0).max(86400);
const text = z
	.string()
	.max(4000)
	.refine((value) => value.trim().length > 0);
const scene = { sceneId: id };
const clip = { ...scene, trackId: id, elementId: id };

const params = z.record(
	z.string().max(64),
	z.union([z.number(), z.string().max(4000), z.boolean()]),
);
const transitionEdge = z.enum(["start", "end"]);

// Órdenes que modifican el proyecto: las únicas que pueden ir dentro de un `batch`.
const operations = [
	z.strictObject({
		type: z.literal("add_text"),
		...scene,
		text,
		startSeconds: seconds,
		durationSeconds: seconds.positive().optional(),
		template: id.optional(),
		params: params.optional(),
	}),
	z.strictObject({
		type: z.literal("add_media"),
		...scene,
		assetId: id,
		startSeconds: seconds,
	}),
	z.strictObject({ type: z.literal("set_text"), ...clip, text }),
	z.strictObject({
		type: z.literal("move"),
		...clip,
		startSeconds: seconds,
		targetTrackId: id.optional(),
	}),
	z.strictObject({
		type: z.literal("split"),
		...clip,
		atSeconds: seconds,
		keep: z.enum(["both", "left", "right"]).default("both"),
	}),
	z.strictObject({ type: z.literal("delete"), ...clip }),
	z.strictObject({
		type: z.literal("trim"),
		...clip,
		fromSeconds: seconds.optional(),
		toSeconds: seconds.optional(),
	}),
	z.strictObject({ type: z.literal("close_gaps"), ...scene, trackId: id }),
	z.strictObject({ type: z.literal("set_params"), ...clip, params }),
	z.strictObject({
		type: z.literal("add_effect"),
		...scene,
		effectType: id,
		startSeconds: seconds,
		durationSeconds: seconds.positive(),
		params: params.optional(),
	}),
	z.strictObject({
		type: z.literal("add_transition"),
		...scene,
		elementId: id,
		where: transitionEdge,
		transitionId: id,
		durationSeconds: z.number().min(0.1).max(5).default(0.5),
	}),
	z.strictObject({
		type: z.literal("remove_transition"),
		...scene,
		elementId: id,
		where: transitionEdge,
	}),
	z.strictObject({
		type: z.literal("add_captions"),
		...scene,
		captions: z
			.array(
				z.strictObject({
					text,
					startSeconds: seconds,
					durationSeconds: seconds.positive(),
				}),
			)
			.min(1)
			.max(500),
	}),
	z.strictObject({
		type: z.literal("cut_ranges"),
		...scene,
		ranges: z
			.array(z.strictObject({ fromSeconds: seconds, toSeconds: seconds }))
			.min(1)
			.max(200),
	}),
	z.strictObject({
		type: z.literal("add_sticker"),
		...scene,
		stickerId: id,
		startSeconds: seconds,
		durationSeconds: seconds.positive().optional(),
		params: params.optional(),
	}),
	z.strictObject({
		type: z.literal("add_animation"),
		...clip,
		animationId: id,
		side: z.enum(["in", "out", "both"]).default("in"),
		durationSeconds: z.number().min(0.1).max(5).default(0.4),
	}),
	z.strictObject({ type: z.literal("remove_animation"), ...clip }),
	z.strictObject({
		type: z.literal("set_keyframes"),
		...clip,
		property: z.enum([
			"transform.positionX",
			"transform.positionY",
			"transform.scaleX",
			"transform.scaleY",
			"transform.rotate",
			"opacity",
			"volume",
		]),
		keyframes: z
			.array(z.strictObject({ atSeconds: seconds, value: z.number() }))
			.min(1)
			.max(100),
	}),
	z.strictObject({
		type: z.literal("set_speed"),
		...clip,
		rate: z.number().min(0.1).max(5),
	}),
] as const;

// Órdenes que tardan (escuchar o mirar el video): no cambian nada y van solas.
const analyses = [
	z.strictObject({
		type: z.literal("transcribe"),
		...scene,
		language: z.string().regex(/^[a-z]{2}$/).optional(),
		model: z.enum(["tiny", "small"]).default("small"),
	}),
	z.strictObject({
		type: z.literal("frames"),
		...scene,
		times: z.array(seconds).min(1).max(6),
	}),
] as const;
const analysis = z.discriminatedUnion("type", [...analyses]);
export type AnalysisCommand = z.infer<typeof analysis>;

const operation = z.discriminatedUnion("type", [...operations]);
export type EditingOperation = z.infer<typeof operation>;

export const editingCommand = z.discriminatedUnion("type", [
	z.strictObject({ type: z.literal("inspect") }),
	z.strictObject({ type: z.literal("catalog") }),
	z.strictObject({
		type: z.literal("batch"),
		commands: z.array(operation).min(1).max(50),
	}),
	...operations,
	...analyses,
]);

export type EditingCommand = z.infer<typeof editingCommand>;

const sessionId = z.uuid();
const commandId = z.uuid();
const projectId = id;
const completion = z.discriminatedUnion("status", [
	z.strictObject({ status: z.literal("succeeded"), result: z.json() }),
	z.strictObject({ status: z.literal("failed"), error: z.string().max(500) }),
]);

export type Completion = z.infer<typeof completion>;
export type EditingResult = Extract<
	Completion,
	{ status: "succeeded" }
>["result"];
const delivery = z.object({ commandId, command: editingCommand });
export type Delivery = z.infer<typeof delivery>;
export const pollResponse = z.object({
	delivery: delivery.nullable().optional(),
	error: z.string().optional(),
});
export const MAX_REQUEST_BYTES = 1024 * 1024;

export const editingRequest = z.discriminatedUnion("action", [
	z.strictObject({
		action: z.literal("submit"),
		sessionId,
		commandId,
		command: editingCommand,
	}),
	z.strictObject({
		action: z.literal("poll"),
		sessionId,
		projectId,
		completed: z.strictObject({ commandId, completion }).optional(),
		running: commandId.optional(),
	}),
	z.strictObject({ action: z.literal("disconnect"), sessionId, projectId }),
]);
