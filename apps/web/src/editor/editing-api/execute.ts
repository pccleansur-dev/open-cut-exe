import { InsertElementCommand } from "@/commands/timeline/element/insert-element";
import type { EditorCore } from "@/core";
import { toElementDurationTicks } from "@/timeline/creation";
import {
	buildElementFromMedia,
	buildTextElement,
} from "@/timeline/element-utils";
import { buildMoveGroup, resolveGroupMove } from "@/timeline/group-move";
import { getDisplayTracks } from "@/timeline/group-move/track-placement";
import type { CreateTimelineElement } from "@/timeline/types";
import {
	mediaTimeFromSeconds,
	mediaTimeToSeconds,
	type MediaTime,
} from "@/wasm";
import type { EditingCommand, EditingResult } from "./protocol";

function seconds(time: MediaTime) {
	return mediaTimeToSeconds({ time });
}

function insert({
	editor,
	element,
}: {
	editor: EditorCore;
	element: CreateTimelineElement;
}) {
	const command = new InsertElementCommand({
		element,
		placement: { mode: "auto" },
	});
	editor.command.execute({ command });
	const trackId = command.getTrackId();
	if (!trackId) throw new Error("Could not place element in the timeline");
	return { trackId, elementId: command.getElementId() };
}

export function executeEditingCommand({
	editor,
	projectId,
	command,
}: {
	editor: EditorCore;
	projectId: string;
	command: EditingCommand;
}): EditingResult {
	const project = editor.project.getActiveOrNull();
	const scene = editor.scenes.getActiveSceneOrNull();
	if (
		project?.metadata.id !== projectId ||
		!scene ||
		editor.project.getIsLoading()
	) {
		throw new Error("The connected project is no longer active");
	}

	if (command.type === "inspect") {
		return {
			projectId,
			projectName: project.metadata.name,
			sceneId: scene.id,
			sceneName: scene.name,
			durationSeconds: seconds(editor.timeline.getTotalDuration()),
			rippleEditing: editor.command.isRippleEnabled,
			assets: editor.media.getAssets().map(({ id, name, type, duration }) => ({
				id,
				name,
				type,
				durationSeconds: duration ?? null,
			})),
			tracks: getDisplayTracks({ tracks: scene.tracks }).map(
				({ id, name, type, elements }) => ({
					id,
					name,
					type,
					elements: elements.map((element) => ({
						id: element.id,
						name: element.name,
						type: element.type,
						startSeconds: seconds(element.startTime),
						durationSeconds: seconds(element.duration),
						trimStartSeconds: seconds(element.trimStart),
						trimEndSeconds: seconds(element.trimEnd),
						...("mediaId" in element && { assetId: element.mediaId }),
						...(element.type === "text" &&
							typeof element.params.content === "string" && {
								text: element.params.content,
							}),
					})),
				}),
			),
		};
	}

	if (command.sceneId !== scene.id) {
		throw new Error("The active scene has changed. Inspect the project again.");
	}

	if (command.type === "add_text") {
		const duration =
			command.durationSeconds === undefined
				? undefined
				: mediaTimeFromSeconds({ seconds: command.durationSeconds });
		if (duration === 0) throw new Error("Text duration is too short");
		return insert({
			editor,
			element: buildTextElement({
				raw: { params: { content: command.text }, duration },
				startTime: mediaTimeFromSeconds({ seconds: command.startSeconds }),
			}),
		});
	}

	if (command.type === "add_media") {
		const asset = editor.media
			.getAssets()
			.find(({ id }) => id === command.assetId);
		if (!asset) throw new Error("Media asset not found");
		const duration = toElementDurationTicks({ seconds: asset.duration });
		if (duration <= 0) throw new Error("Media asset has no usable duration");
		return insert({
			editor,
			element: buildElementFromMedia({
				mediaId: asset.id,
				mediaType: asset.type,
				name: asset.name,
				duration,
				startTime: mediaTimeFromSeconds({ seconds: command.startSeconds }),
			}),
		});
	}

	const { trackId, elementId } = command;
	const ref = { trackId, elementId };
	const elements = [ref];
	const [match] = editor.timeline.getElementsWithTracks({ elements });
	if (!match) throw new Error("Timeline element not found");
	const { element } = match;

	switch (command.type) {
		case "set_text":
			if (element.type !== "text") throw new Error("Element is not text");
			editor.timeline.updateElements({
				updates: [{ ...ref, patch: { params: { content: command.text } } }],
			});
			return ref;
		case "move": {
			const group = buildMoveGroup({
				anchorRef: ref,
				selectedElements: [],
				tracks: scene.tracks,
			});
			if (!group) throw new Error("Timeline element cannot be moved");
			const targetTrackId = command.targetTrackId ?? trackId;
			const plan = resolveGroupMove({
				group,
				tracks: scene.tracks,
				anchorStartTime: mediaTimeFromSeconds({
					seconds: command.startSeconds,
				}),
				target: { kind: "existingTrack", anchorTargetTrackId: targetTrackId },
			});
			const move = plan?.moves[0];
			if (!plan || !move)
				throw new Error("Cannot move element to the requested position");
			editor.timeline.moveElements(plan);
			return {
				trackId: move.targetTrackId,
				elementId,
				startSeconds: seconds(move.newStartTime),
			};
		}
		case "split": {
			const splitTime = mediaTimeFromSeconds({ seconds: command.atSeconds });
			if (
				splitTime <= element.startTime ||
				splitTime >= element.startTime + element.duration
			) {
				throw new Error("Split time must be inside the element");
			}
			const right = editor.timeline.splitElements({
				elements,
				splitTime,
				retainSide: command.keep,
			});
			return {
				left: command.keep === "right" ? null : ref,
				right: right[0] ?? null,
			};
		}
		case "delete":
			editor.timeline.deleteElements({ elements });
			return ref;
	}
}
