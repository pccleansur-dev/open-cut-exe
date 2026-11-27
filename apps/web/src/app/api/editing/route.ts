import { timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { findAiTokenOwner } from "@/ai/token-store";
import { isAuthEnabled, readSession, SESSION_COOKIE } from "@/auth/access";
import {
	editingRequest,
	MAX_REQUEST_BYTES,
	type Completion,
	type Delivery,
} from "@/editor/editing-api/protocol";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const SESSION_TIMEOUT = 20_000;
const COMMAND_TIMEOUT = 20_000;
const RESULT_RETENTION = 120_000;
const MAX_SESSIONS = 16;
const MAX_SESSIONS_PER_OWNER = 4;
const MAX_COMMANDS = 128;

type CommandState =
	| { status: "queued" | "running" }
	| { status: "expired" | "unknown"; error: string }
	| Completion;

type Session = {
	owner: string;
	projectId: string;
	expiresAt: number;
	commandId?: string;
};
type Job = {
	owner: string;
	sessionId: string;
	command: Delivery["command"];
	state: CommandState;
	expiresAt: number;
};

const sessions = new Map<string, Session>();
const jobs = new Map<string, Job>();

function reply({ body, status = 200 }: { body: unknown; status?: number }) {
	return Response.json(body, {
		status,
		headers: { "Cache-Control": "no-store" },
	});
}

function failure({ error, status }: { error: string; status: number }) {
	return reply({ body: { error }, status });
}

type Caller = { owner: string; isAi: boolean; isBrowser: boolean };

/**
 * Con usuarios configurados: la IA entra con su token (envía órdenes y consulta) y la pestaña
 * del editor con la sesión del navegador (las recibe). Cada quien ve solo lo suyo.
 * Sin usuarios (modo local): un único token en OPENCUT_EDITING_API_TOKEN hace ambas cosas.
 */
async function authorize(request: Request): Promise<Caller | Response> {
	const authorization = request.headers.get("authorization") ?? "";
	if (isAuthEnabled()) {
		if (authorization) {
			const owner = await findAiTokenOwner({
				token: authorization.replace(/^Bearer /, ""),
			});
			return owner
				? { owner, isAi: true, isBrowser: false }
				: failure({ error: "Invalid editing API token", status: 401 });
		}
		const cookie = request.headers
			.get("cookie")
			?.split(";")
			.map((part) => part.trim())
			.find((part) => part.startsWith(`${SESSION_COOKIE}=`));
		const owner = readSession({
			token: cookie?.slice(SESSION_COOKIE.length + 1),
		});
		return owner
			? { owner, isAi: false, isBrowser: true }
			: failure({ error: "Missing editing API token", status: 401 });
	}

	const token = process.env.OPENCUT_EDITING_API_TOKEN;
	if (!token || !/^[A-Za-z0-9_-]{32,128}$/.test(token)) {
		return failure({ error: "Editing API is disabled", status: 404 });
	}

	const expected = Buffer.from(`Bearer ${token}`);
	const provided = Buffer.from(authorization);
	if (
		provided.length !== expected.length ||
		!timingSafeEqual(provided, expected)
	) {
		return failure({ error: "Invalid editing API token", status: 401 });
	}
	return { owner: "local", isAi: true, isBrowser: true };
}

function expireJob({ job, now }: { job: Job; now: number }) {
	if (job.state.status === "queued") {
		job.state = { status: "expired", error: "Editor did not receive command" };
	} else if (job.state.status === "running") {
		job.state = { status: "unknown", error: "Editor did not confirm outcome" };
	} else {
		return;
	}
	job.expiresAt = now + RESULT_RETENTION;
}

function disconnect({
	sessionId,
	session,
	now,
}: {
	sessionId: string;
	session: Session;
	now: number;
}) {
	const job = session.commandId ? jobs.get(session.commandId) : undefined;
	if (job) expireJob({ job, now });
	sessions.delete(sessionId);
}

function prune(now: number) {
	for (const [sessionId, session] of sessions) {
		if (session.expiresAt <= now) disconnect({ sessionId, session, now });
	}
	for (const [commandId, job] of jobs) {
		if (job.expiresAt > now) continue;
		if (job.state.status === "running" || job.state.status === "queued") {
			expireJob({ job, now });
			const session = sessions.get(job.sessionId);
			if (session?.commandId === commandId) delete session.commandId;
		} else {
			jobs.delete(commandId);
		}
	}
}

function commandResponse({ commandId, job }: { commandId: string; job: Job }) {
	return { commandId, ...job.state };
}

export async function GET(request: Request) {
	const caller = await authorize(request);
	if (caller instanceof Response) return caller;
	if (!caller.isAi) return failure({ error: "Token required", status: 403 });

	prune(Date.now());

	const commandId = new URL(request.url).searchParams.get("commandId");
	if (commandId !== null) {
		const job = jobs.get(commandId);
		return job && job.owner === caller.owner
			? reply({ body: commandResponse({ commandId, job }) })
			: failure({ error: "Command not found", status: 404 });
	}

	return reply({
		body: {
			sessions: Array.from(sessions)
				.filter(([, session]) => session.owner === caller.owner)
				.map(([sessionId, { projectId }]) => ({ sessionId, projectId })),
		},
	});
}

async function readJson(request: Request) {
	const reader = request.body?.getReader();
	if (!reader)
		return { error: failure({ error: "Expected JSON body", status: 400 }) };

	const decoder = new TextDecoder();
	const parts: string[] = [];
	let bytes = 0;
	try {
		for (;;) {
			const { done, value } = await reader.read();
			if (done) break;
			bytes += value.byteLength;
			if (bytes > MAX_REQUEST_BYTES) {
				void reader.cancel().catch(() => {});
				return {
					error: failure({ error: "Request body is too large", status: 413 }),
				};
			}
			parts.push(decoder.decode(value, { stream: true }));
		}
		parts.push(decoder.decode());
		return { value: JSON.parse(parts.join("")) as unknown };
	} catch {
		return { error: failure({ error: "Invalid JSON body", status: 400 }) };
	} finally {
		reader.releaseLock();
	}
}

export async function POST(request: Request) {
	const caller = await authorize(request);
	if (caller instanceof Response) return caller;
	// Exigir JSON obliga a una consulta previa (CORS) a cualquier otro sitio que lo intente.
	if (!request.headers.get("content-type")?.startsWith("application/json")) {
		return failure({ error: "Expected application/json", status: 415 });
	}

	const body = await readJson(request);
	if (body.error) return body.error;
	const parsed = editingRequest.safeParse(body.value);
	if (!parsed.success) {
		return reply({
			body: { error: "Invalid request", issues: z.treeifyError(parsed.error) },
			status: 400,
		});
	}

	const now = Date.now();
	prune(now);
	const message = parsed.data;
	if (message.action === "submit" ? !caller.isAi : !caller.isBrowser) {
		return failure({ error: "Action not allowed", status: 403 });
	}
	const found = sessions.get(message.sessionId);
	if (found && found.owner !== caller.owner) {
		return failure({ error: "Session not found", status: 404 });
	}
	const existingSession = found;

	if (message.action === "submit") {
		const { commandId, command, sessionId } = message;
		const existingJob = jobs.get(commandId);
		if (existingJob) {
			if (
				existingJob.owner !== caller.owner ||
				existingJob.sessionId !== sessionId ||
				JSON.stringify(existingJob.command) !== JSON.stringify(command)
			) {
				return failure({ error: "Command ID already used", status: 409 });
			}
			return reply({ body: commandResponse({ commandId, job: existingJob }) });
		}
		if (!existingSession)
			return failure({ error: "Session not found", status: 404 });
		if (existingSession.commandId) {
			return failure({
				error: "Session has a command in progress",
				status: 409,
			});
		}
		if (jobs.size >= MAX_COMMANDS) {
			return failure({ error: "Command capacity reached", status: 503 });
		}

		const job: Job = {
			owner: caller.owner,
			sessionId,
			command,
			state: { status: "queued" },
			expiresAt: now + COMMAND_TIMEOUT,
		};
		jobs.set(commandId, job);
		existingSession.commandId = commandId;
		return reply({ body: commandResponse({ commandId, job }), status: 202 });
	}

	if (existingSession && existingSession.projectId !== message.projectId) {
		return failure({
			error: "Session belongs to another project",
			status: 409,
		});
	}
	if (message.action === "disconnect") {
		if (existingSession)
			disconnect({
				sessionId: message.sessionId,
				session: existingSession,
				now,
			});
		return reply({ body: { disconnected: true } });
	}

	if (!existingSession) {
		if (
			Array.from(sessions.values()).some(
				({ owner, projectId }) =>
					owner === caller.owner && projectId === message.projectId,
			)
		) {
			return failure({
				error: "Project already connected in another tab",
				status: 409,
			});
		}
		const owned = Array.from(sessions.values()).filter(
			({ owner }) => owner === caller.owner,
		).length;
		if (sessions.size >= MAX_SESSIONS || owned >= MAX_SESSIONS_PER_OWNER) {
			return failure({ error: "Session capacity reached", status: 503 });
		}
	}
	const session = existingSession ?? {
		owner: caller.owner,
		projectId: message.projectId,
		expiresAt: 0,
	};
	session.expiresAt = now + SESSION_TIMEOUT;
	sessions.set(message.sessionId, session);

	const commandId = session.commandId;
	const job = commandId ? jobs.get(commandId) : undefined;
	// Mientras la pestaña siga avisando que trabaja, una orden larga no vence.
	if (job?.state.status === "running" && message.running === commandId) {
		job.expiresAt = now + COMMAND_TIMEOUT;
	}
	if (
		commandId &&
		job?.state.status === "running" &&
		message.completed?.commandId === commandId
	) {
		job.state = message.completed.completion;
		job.expiresAt = now + RESULT_RETENTION;
		delete session.commandId;
	}

	let delivery: Delivery | null = null;
	if (commandId && job?.state.status === "queued") {
		job.state = { status: "running" };
		job.expiresAt = now + COMMAND_TIMEOUT;
		delivery = { commandId, command: job.command };
	}

	return reply({ body: { delivery } });
}
