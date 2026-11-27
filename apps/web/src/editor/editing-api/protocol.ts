import { z } from "zod";

const id = z.string().min(1).max(128);
const seconds = z.number().min(0).max(86400);
const text = z
	.string()
	.max(4000)
	.refine((value) => value.trim().length > 0);
const scene = { sceneId: id };
const clip = { ...scene, trackId: id, elementId: id };

export const editingCommand = z.discriminatedUnion("type", [
	z.strictObject({ type: z.literal("inspect") }),
	z.strictObject({
		type: z.literal("add_text"),
		...scene,
		text,
		startSeconds: seconds,
		durationSeconds: seconds.positive().optional(),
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
	}),
	z.strictObject({ action: z.literal("disconnect"), sessionId, projectId }),
]);
