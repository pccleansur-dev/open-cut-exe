/** Cómo se reacomoda el resto cuando un clip cambia de duración por la velocidad. */
export type LayoutElement = {
	id: string;
	start: number;
	duration: number;
	/** Video y audio: se pueden correr, pero no estirar sin cambiarles la velocidad. */
	isMedia: boolean;
};

export type LayoutChange = {
	trackId: string;
	elementId: string;
	start: number;
	duration: number;
};

export function layoutAfterRetime({
	tracks,
	changedId,
	start,
	oldDuration,
	newDuration,
}: {
	tracks: Array<{ id: string; elements: LayoutElement[] }>;
	changedId: string;
	start: number;
	oldDuration: number;
	newDuration: number;
}): LayoutChange[] {
	const oldEnd = start + oldDuration;
	const delta = newDuration - oldDuration;
	// Lo que está encima del clip se acomoda en proporción; lo posterior se corre.
	const move = (time: number) => {
		if (time <= start) return time;
		if (time >= oldEnd) return time + delta;
		return Math.round(start + ((time - start) * newDuration) / oldDuration);
	};

	const changes: LayoutChange[] = [];
	for (const track of tracks) {
		let previousEnd = 0;
		for (const element of [...track.elements].sort((a, b) => a.start - b.start)) {
			if (element.id === changedId) {
				previousEnd = element.start + newDuration;
				continue;
			}
			let nextStart: number;
			let nextEnd: number;
			if (element.isMedia) {
				nextStart = element.start >= oldEnd ? element.start + delta : element.start;
				// Nunca se monta sobre lo anterior de su misma pista.
				nextStart = Math.max(nextStart, previousEnd);
				nextEnd = nextStart + element.duration;
			} else {
				nextStart = Math.max(move(element.start), previousEnd);
				nextEnd = Math.max(nextStart + 1, move(element.start + element.duration));
			}
			previousEnd = nextEnd;
			if (
				nextStart !== element.start ||
				nextEnd - nextStart !== element.duration
			) {
				changes.push({
					trackId: track.id,
					elementId: element.id,
					start: nextStart,
					duration: nextEnd - nextStart,
				});
			}
		}
	}
	return changes;
}
