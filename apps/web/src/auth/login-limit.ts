/** Límite de intentos fallidos en memoria (una sola instancia del servidor). */
const WINDOW_MS = 15 * 60 * 1000;
const MAX_KEYS = 5000;
const failures = new Map<string, { count: number; until: number }>();

export function isBlocked({
	key,
	max,
	now = Date.now(),
}: {
	key: string;
	max: number;
	now?: number;
}): boolean {
	const entry = failures.get(key);
	return Boolean(entry && entry.until > now && entry.count >= max);
}

export function recordFailure({
	key,
	now = Date.now(),
}: {
	key: string;
	now?: number;
}): void {
	const entry = failures.get(key);
	if (entry && entry.until > now) {
		entry.count++;
		return;
	}
	if (failures.size >= MAX_KEYS) {
		const oldest = failures.keys().next().value;
		if (oldest !== undefined) failures.delete(oldest);
	}
	failures.set(key, { count: 1, until: now + WINDOW_MS });
}

export function clearFailures(key: string): void {
	failures.delete(key);
}
