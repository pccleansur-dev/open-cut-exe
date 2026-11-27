import { InsertElementCommand } from "@/commands/timeline/element/insert-element";
import type { EditorCore } from "@/core";
import {
	cloneAnimationsPlain,
	stripWindowKeys,
} from "@/animation/window-keys";
import { effectsRegistry } from "@/effects";
import { buildConstantRetime } from "@/retime";
import { knownStickerSize } from "@/stickers/intrinsic-size";
import { EMOJIS } from "@/stickers/providers/emojis";
import { LABELS } from "@/stickers/providers/labels";
import { parseShapeStickerId } from "@/stickers/providers/shapes";
import {
	buildTextAnimations,
	TEXT_ANIM_PREFIX,
	TEXT_ANIMATIONS,
} from "@/text/animations";
import { insertCaptionChunksAsTextTrack } from "@/subtitles/insert";
import type { ParamDefinition } from "@/params";
import { elementParamRegistry, getElementParams } from "@/params/registry";
import { TEXT_TEMPLATES, buildTextTemplateElement } from "@/text/templates";
import { applyTransition, removeTransition } from "@/transitions/apply";
import { TRANSITIONS } from "@/transitions/definitions";
import { toElementDurationTicks } from "@/timeline/creation";
import {
	buildEffectElement,
	buildElementFromMedia,
	buildGraphicElement,
	buildStickerElement,
	buildTextElement,
} from "@/timeline/element-utils";
import { buildMoveGroup, resolveGroupMove } from "@/timeline/group-move";
import { getDisplayTracks } from "@/timeline/group-move/track-placement";
import type { CreateTimelineElement } from "@/timeline/types";
import {
	mediaTimeFromSeconds,
	mediaTimeToSeconds,
	roundMediaTime,
	type MediaTime,
} from "@/wasm";
import type {
	EditingCommand,
	EditingOperation,
	EditingResult,
} from "./protocol";
import { mergeRanges, type Range } from "./ranges";
import { layoutAfterRetime } from "./retime-layout";
import { validateParams } from "./validate-params";

function seconds(time: MediaTime) {
	return mediaTimeToSeconds({ time });
}

function insert({
	editor,
	element,
	trackType,
}: {
	editor: EditorCore;
	element: CreateTimelineElement;
	trackType?: "effect";
}) {
	const command = new InsertElementCommand({
		element,
		placement: { mode: "auto", ...(trackType && { trackType }) },
	});
	editor.command.execute({ command });
	const trackId = command.getTrackId();
	if (!trackId) throw new Error("Could not place element in the timeline");
	return { trackId, elementId: command.getElementId() };
}

function describeParams(definitions: readonly ParamDefinition[]) {
	return definitions.map((definition) => ({
		key: definition.key,
		type: definition.type,
		default: definition.default,
		...(definition.type === "number" && {
			min: definition.min ?? null,
			max: definition.max ?? null,
		}),
		...(definition.type === "select" && {
			options: definition.options.map((option) => option.value),
		}),
	}));
}

/** Lo que la IA puede usar: transiciones, efectos, plantillas y parámetros editables. */
function catalog(): EditingResult {
	return {
		transitions: TRANSITIONS.map(({ id, name, description }) => ({
			id,
			name,
			description,
		})),
		effects: effectsRegistry.getAll().map((effect) => ({
			effectType: effect.type,
			name: effect.name,
			params: describeParams(effect.params),
		})),
		textTemplates: TEXT_TEMPLATES.map(({ id, name, seconds }) => ({
			id,
			name,
			defaultSeconds: seconds,
		})),
		animations: TEXT_ANIMATIONS.map(({ id, name }) => ({ id, name })),
		stickers: {
			emojis: EMOJIS.map(({ value, name }) => `emojis:${value} ${name}`),
			labels: LABELS.map(({ value, name }) => `labels:${value} ${name}`),
			shapes: [
				"rectangle",
				"ellipse",
				"polygon",
				"star",
				"triangle",
				"diamond",
				"hexagon",
			].map((shape) => `shapes:${shape}`),
			flags: "flags:XX, con el código de país en mayúsculas (flags:AR)",
		},
		elementParams: Object.fromEntries(
			(["video", "image", "text", "sticker", "graphic", "audio"] as const).map(
				(type) => [type, describeParams(elementParamRegistry.get(type))],
			),
		),
	};
}

function findEffect(effectType: string) {
	if (!effectsRegistry.has(effectType)) {
		throw new Error("Unknown effect. Use catalog to list them.");
	}
	return effectsRegistry.get(effectType);
}

/**
 * Quita tramos de tiempo en todas las pistas y corre lo que sigue hacia atrás, para que
 * video, audio y textos sigan sincronizados.
 */
function cutRanges({
	editor,
	ranges,
}: {
	editor: EditorCore;
	ranges: Range[];
}): EditingResult {
	const total = seconds(editor.timeline.getTotalDuration());
	// Del último al primero: así los tiempos de los tramos que faltan no cambian.
	const ordered = mergeRanges(ranges);
	if (ordered[0].toSeconds > total + 0.1) {
		throw new Error(`The timeline ends at ${total}s`);
	}
	const getTracks = () =>
		getDisplayTracks({
			tracks: editor.scenes.getActiveScene().tracks,
		});
	// Con el modo "ripple" del editor activo los huecos se cerrarían dos veces.
	const wasRipple = editor.command.isRippleEnabled;
	editor.command.isRippleEnabled = false;
	try {
		for (const range of ordered) {
			const from = mediaTimeFromSeconds({ seconds: range.fromSeconds });
			const to = mediaTimeFromSeconds({ seconds: range.toSeconds });
			for (const at of [from, to]) {
				const crossing = getTracks().flatMap((track) =>
					track.elements
						.filter(
							(element) =>
								element.startTime < at &&
								element.startTime + element.duration > at,
						)
						.map((element) => ({ trackId: track.id, elementId: element.id })),
				);
				if (crossing.length > 0) {
					editor.timeline.splitElements({ elements: crossing, splitTime: at });
				}
			}
			const inside = getTracks().flatMap((track) =>
				track.elements
					.filter(
						(element) =>
							element.startTime >= from &&
							element.startTime + element.duration <= to,
					)
					.map((element) => ({ trackId: track.id, elementId: element.id })),
			);
			if (inside.length > 0) {
				editor.timeline.deleteElements({ elements: inside });
			}
			const updates = getTracks().flatMap((track) =>
				[...track.elements]
					.sort((a, b) => a.startTime - b.startTime)
					.filter((element) => element.startTime >= to)
					.map((element) => ({
						trackId: track.id,
						elementId: element.id,
						patch: {
							startTime: roundMediaTime({
								time: element.startTime - (to - from),
							}),
						},
					})),
			);
			editor.timeline.updateElements({ updates });
		}
	} finally {
		editor.command.isRippleEnabled = wasRipple;
	}
	return {
		removedRanges: ordered.length,
		durationSeconds: seconds(editor.timeline.getTotalDuration()),
	};
}

/** Arma una figura o un sticker a partir de su identificador del catálogo. */
function buildSticker({
	stickerId,
	startTime,
}: {
	stickerId: string;
	startTime: MediaTime;
}): CreateTimelineElement {
	if (stickerId.startsWith("shapes:")) {
		const preset = parseShapeStickerId({ stickerId });
		if (!preset) throw new Error("Unknown shape. Use catalog to list them.");
		return buildGraphicElement({
			definitionId: preset.definitionId,
			name: preset.name,
			startTime,
			params: preset.params,
		});
	}
	const [provider, value = ""] = stickerId.split(":");
	const known =
		(provider === "emojis" && EMOJIS.some((item) => item.value === value)) ||
		(provider === "labels" && LABELS.some((item) => item.value === value)) ||
		(provider === "flags" && /^[A-Z]{2}(-[A-Z]{2,3})?$/.test(value));
	if (!known) throw new Error("Unknown sticker. Use catalog to list them.");
	const size = knownStickerSize(stickerId);
	const names = provider === "emojis" ? EMOJIS : LABELS;
	return buildStickerElement({
		stickerId,
		name: names.find((item) => item.value === value)?.name ?? value,
		startTime,
		intrinsicWidth: size?.width,
		intrinsicHeight: size?.height,
	});
}

/** Aplica todo o nada: si una orden falla, se deshacen las anteriores. */
function runBatch({
	editor,
	projectId,
	commands,
}: {
	editor: EditorCore;
	projectId: string;
	commands: EditingOperation[];
}): EditingResult {
	const before = editor.command.getHistoryLength();
	const results: EditingResult[] = [];
	for (const [index, command] of commands.entries()) {
		try {
			results.push(executeEditingCommand({ editor, projectId, command }));
		} catch (error) {
			while (editor.command.getHistoryLength() > before) editor.command.undo();
			const reason = error instanceof Error ? error.message : "failed";
			throw new Error(
				`Command ${index + 1} (${command.type}) failed, nothing was applied: ${reason}`,
			);
		}
	}
	return { results };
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
	if (command.type === "catalog") return catalog();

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
			canvasSize: {
				width: project.settings.canvasSize.width,
				height: project.settings.canvasSize.height,
			},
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
						...(element.type === "effect" && {
							effectType: element.effectType,
						}),
						// Solo lo que difiere del valor por defecto, para no inflar la respuesta.
						params: Object.fromEntries(
							Object.entries(element.params ?? {}).filter(
								([key, value]) =>
									getElementParams({ element }).find((p) => p.key === key)
										?.default !== value,
							),
						),
					})),
				}),
			),
		};
	}

	if (command.type === "batch") {
		return runBatch({ editor, projectId, commands: command.commands });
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
		const params = validateParams({
			definitions: elementParamRegistry.get("text"),
			params: command.params ?? {},
		});
		const startTime = mediaTimeFromSeconds({ seconds: command.startSeconds });
		if (command.template === undefined) {
			return insert({
				editor,
				element: buildTextElement({
					raw: { params: { ...params, content: command.text }, duration },
					startTime,
				}),
			});
		}
		const template = TEXT_TEMPLATES.find(({ id }) => id === command.template);
		if (!template) throw new Error("Unknown template. Use catalog to list them.");
		const element = buildTextTemplateElement({
			editor,
			template,
			startSeconds: command.startSeconds,
			durationSeconds: command.durationSeconds,
			content: command.text,
		});
		return insert({
			editor,
			element: {
				...element,
				params: { ...element.params, ...params },
			} as CreateTimelineElement,
		});
	}

	if (command.type === "add_sticker") {
		const element = buildSticker({
			stickerId: command.stickerId,
			startTime: mediaTimeFromSeconds({ seconds: command.startSeconds }),
		});
		const params = validateParams({
			definitions: elementParamRegistry.get(
				element.type === "graphic" ? "graphic" : "sticker",
			),
			params: command.params ?? {},
		});
		return insert({
			editor,
			element: {
				...element,
				...(command.durationSeconds !== undefined && {
					duration: mediaTimeFromSeconds({ seconds: command.durationSeconds }),
				}),
				params: { ...("params" in element ? element.params : {}), ...params },
			} as CreateTimelineElement,
		});
	}

	if (command.type === "add_captions") {
		const trackId = insertCaptionChunksAsTextTrack({
			editor,
			captions: command.captions.map((caption) => ({
				text: caption.text,
				startTime: caption.startSeconds,
				duration: caption.durationSeconds,
			})),
		});
		if (!trackId) throw new Error("Could not add captions");
		return { trackId, count: command.captions.length };
	}

	if (command.type === "cut_ranges") {
		return cutRanges({ editor, ranges: command.ranges });
	}

	if (command.type === "transcribe" || command.type === "frames") {
		throw new Error("This command cannot run here");
	}

	if (command.type === "add_effect") {
		const definition = findEffect(command.effectType);
		const params = validateParams({
			definitions: definition.params,
			params: command.params ?? {},
		});
		const element = buildEffectElement({
			effectType: command.effectType,
			startTime: mediaTimeFromSeconds({ seconds: command.startSeconds }),
			duration: mediaTimeFromSeconds({ seconds: command.durationSeconds }),
		});
		return insert({
			editor,
			element: {
				...element,
				name: definition.name,
				params: { ...element.params, ...params },
			},
			trackType: "effect",
		});
	}

	if (
		command.type === "add_transition" ||
		command.type === "remove_transition"
	) {
		const target = { editor, where: command.where, clipId: command.elementId };
		const outcome =
			command.type === "add_transition"
				? applyTransition({
						...target,
						transitionId: command.transitionId,
						durationSeconds: command.durationSeconds,
					})
				: removeTransition(target);
		if (!outcome.ok) throw new Error(outcome.message);
		return { message: outcome.message };
	}

	if (command.type === "close_gaps") {
		const track = getDisplayTracks({ tracks: scene.tracks }).find(
			({ id }) => id === command.trackId,
		);
		if (!track) throw new Error("Track not found");
		let cursor = 0;
		const updates = [...track.elements]
			.sort((a, b) => a.startTime - b.startTime)
			.map((element) => {
				const startTime = roundMediaTime({ time: cursor });
				cursor += element.duration;
				return {
					trackId: track.id,
					elementId: element.id,
					patch: { startTime },
				};
			});
		editor.timeline.updateElements({ updates });
		return {
			trackId: track.id,
			endSeconds: seconds(roundMediaTime({ time: cursor })),
		};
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
		case "add_animation":
		case "remove_animation": {
			if (element.type === "audio" || element.type === "effect") {
				throw new Error("This element cannot be animated");
			}
			let animations = element.animations;
			if (command.type === "add_animation") {
				if (!TEXT_ANIMATIONS.some((item) => item.id === command.animationId)) {
					throw new Error("Unknown animation. Use catalog to list them.");
				}
				const { canvasSize } = project.settings;
				animations = buildTextAnimations({
					source: element.animations,
					element,
					animationId: command.animationId,
					side: command.side,
					seconds: command.durationSeconds,
					ctx: {
						canvasWidth: canvasSize.width,
						canvasHeight: canvasSize.height,
					},
				});
			} else {
				const copy = cloneAnimationsPlain(element.animations);
				for (const side of ["in", "out"] as const) {
					stripWindowKeys({ animations: copy, prefix: TEXT_ANIM_PREFIX, side });
				}
				animations = copy as typeof animations;
			}
			editor.timeline.updateElements({
				updates: [{ ...ref, patch: { animations } as never }],
			});
			return ref;
		}
		case "set_keyframes": {
			const definitions = getElementParams({ element });
			const duration = seconds(element.duration);
			const keyframes = command.keyframes.map(({ atSeconds, value }) => {
				validateParams({ definitions, params: { [command.property]: value } });
				if (atSeconds > duration + 0.001) {
					throw new Error(`The element lasts ${duration}s`);
				}
				return {
					...ref,
					propertyPath: command.property,
					// Tiempo contado desde el inicio del elemento.
					time: mediaTimeFromSeconds({ seconds: atSeconds }),
					value,
					interpolation: "linear" as const,
				};
			});
			editor.timeline.upsertKeyframes({ keyframes });
			return ref;
		}
		case "set_speed": {
			if (element.type !== "video" && element.type !== "audio") {
				throw new Error("Speed only applies to video and audio");
			}
			const oldDuration = element.duration;
			// Posiciones de todas las pistas antes del cambio.
			const before = getDisplayTracks({ tracks: scene.tracks }).map((track) => ({
				id: track.id,
				elements: track.elements.map((other) => ({
					id: other.id,
					start: other.startTime as number,
					duration: other.duration as number,
					isMedia: other.type === "video" || other.type === "audio",
				})),
			}));
			const wasRipple = editor.command.isRippleEnabled;
			editor.command.isRippleEnabled = false;
			try {
				editor.timeline.updateElementRetime({
					trackId,
					elementId,
					retime:
						command.rate === 1
							? undefined
							: buildConstantRetime({
									rate: command.rate,
									maintainPitch: true,
								}),
				});
				const [updated] = editor.timeline.getElementsWithTracks({ elements });
				const changes = layoutAfterRetime({
					tracks: before,
					changedId: elementId,
					start: element.startTime,
					oldDuration,
					newDuration: updated.element.duration,
				});
				editor.timeline.updateElements({
					updates: changes.map((change) => ({
						trackId: change.trackId,
						elementId: change.elementId,
						patch: {
							startTime: roundMediaTime({ time: change.start }),
							duration: roundMediaTime({ time: change.duration }),
						},
					})),
				});
				return { ...ref, durationSeconds: seconds(updated.element.duration) };
			} finally {
				editor.command.isRippleEnabled = wasRipple;
			}
		}
		case "set_params": {
			const definitions =
				element.type === "effect"
					? findEffect(element.effectType).params
					: getElementParams({ element });
			const params = validateParams({ definitions, params: command.params });
			editor.timeline.updateElements({
				updates: [{ ...ref, patch: { params } }],
			});
			return ref;
		}
		case "trim": {
			const start = element.startTime;
			const end = roundMediaTime({
				time: element.startTime + element.duration,
			});
			const from =
				command.fromSeconds === undefined
					? start
					: mediaTimeFromSeconds({ seconds: command.fromSeconds });
			const to =
				command.toSeconds === undefined
					? end
					: mediaTimeFromSeconds({ seconds: command.toSeconds });
			if (from < start || to > end || from >= to || (from === start && to === end)) {
				throw new Error(
					`Trim range must be inside the element (${seconds(start)}s to ${seconds(end)}s)`,
				);
			}
			let current = ref;
			if (from > start) {
				const [right] = editor.timeline.splitElements({
					elements: [current],
					splitTime: from,
					retainSide: "right",
				});
				current = right ?? current;
			}
			if (to < end) {
				editor.timeline.splitElements({
					elements: [current],
					splitTime: to,
					retainSide: "left",
				});
			}
			return current;
		}
	}
}
