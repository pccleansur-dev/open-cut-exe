"use client";

import { useSearchParams } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { useEditor } from "@/editor/use-editor";
import { runAnalysis } from "./analyze";
import { executeEditingCommand } from "./execute";
import { MAX_REQUEST_BYTES, pollResponse, type Completion } from "./protocol";

const endpoint = "/api/editing";
const ANALYSIS_TIMEOUT_MS = 20 * 60 * 1000;
const CONNECTED = "Tu IA puede editar este proyecto";

function toFailure(error: unknown): Completion {
	return {
		status: "failed",
		error:
			error instanceof Error
				? error.message.slice(0, 500)
				: "Editing command failed",
	};
}

// Los navegadores frenan los temporizadores de pestañas ocultas, y el editor queda oculto
// justo cuando se trabaja en la ventana de la IA. Un temporizador en un worker no se frena.
function createTicker() {
	const url = URL.createObjectURL(
		new Blob(["onmessage=(e)=>setTimeout(()=>postMessage(0),e.data)"], {
			type: "text/javascript",
		}),
	);
	const worker = new Worker(url);
	URL.revokeObjectURL(url);
	return {
		after(ms: number, run: () => void) {
			worker.onmessage = run;
			worker.postMessage(ms);
		},
		stop: () => worker.terminate(),
	};
}

/**
 * Con usuarios (web): se conecta solo si la persona generó su token de IA.
 * En modo local: con `?editing-api=1` y el token del servidor pegado a mano.
 */
export function EditingApiConnection({ projectId }: { projectId: string }) {
	const isManual = useSearchParams().get("editing-api") === "1";
	const [mode, setMode] = useState<"auto" | "manual" | null>(null);

	useEffect(() => {
		let isActive = true;
		fetch("/api/ai-token")
			.then(async (response) => {
				if (!response.ok) return isManual ? "manual" : null;
				const body = (await response.json()) as { createdAt: string | null };
				return body.createdAt ? "auto" : null;
			})
			.then((next) => {
				if (isActive) setMode(next as "auto" | "manual" | null);
			})
			.catch(() => {});
		return () => {
			isActive = false;
		};
	}, [isManual]);

	return mode ? (
		<Connection key={projectId} projectId={projectId} isAuto={mode === "auto"} />
	) : null;
}

function Connection({
	projectId,
	isAuto,
}: {
	projectId: string;
	isAuto: boolean;
}) {
	const editor = useEditor();
	// token null: la pestaña se identifica con la sesión iniciada.
	const [connection, setConnection] = useState<{
		token: string | null;
		sessionId: string;
	} | null>(() =>
		isAuto ? { token: null, sessionId: crypto.randomUUID() } : null,
	);
	const [status, setStatus] = useState("");

	useEffect(() => {
		if (!connection) return;
		const { token, sessionId } = connection;
		const controller = new AbortController();
		const { signal } = controller;
		const headers: Record<string, string> = {
			"Content-Type": "application/json",
		};
		if (token) headers.Authorization = `Bearer ${token}`;
		const credentials: RequestCredentials = token ? "omit" : "same-origin";
		const ticker = createTicker();
		let completed: { commandId: string; completion: Completion } | undefined;
		// Orden larga en curso: se sigue consultando para que no venza.
		let running: string | undefined;

		function finish(commandId: string, completion: Completion) {
			const reply = JSON.stringify({ commandId, completion });
			completed = {
				commandId,
				completion:
					new TextEncoder().encode(reply).byteLength > MAX_REQUEST_BYTES - 1024
						? toFailure(new Error("The editor result exceeds the API response limit"))
						: completion,
			};
		}

		async function poll() {
			try {
				const response = await fetch(endpoint, {
					method: "POST",
					headers,
					credentials,
					redirect: "error",
					signal,
					body: JSON.stringify({
						action: "poll",
						sessionId,
						projectId,
						completed,
						running,
					}),
				});
				const payload = pollResponse.parse(await response.json());
				if (signal.aborted) return;
				if (response.status >= 500) throw new Error(payload.error);
				// Al recargar, la sesión anterior tarda unos segundos en vencer: se reintenta.
				if (response.status === 409) {
					setStatus("Este proyecto está conectado en otra pestaña. Reintentando…");
					ticker.after(3000, poll);
					return;
				}
				if (!response.ok) {
					setStatus(payload.error ?? "No se pudo conectar con la IA");
					setConnection(null);
					return;
				}

				if (!running) setStatus(CONNECTED);
				completed = undefined;
				if (payload.delivery) {
					const { commandId, command } = payload.delivery;
					if (command.type === "transcribe" || command.type === "frames") {
						running = commandId;
						let timeout: ReturnType<typeof setTimeout> | undefined;
						void Promise.race([
							runAnalysis({
								editor,
								projectId,
								command,
								onStatus: (message) => {
									if (!signal.aborted) setStatus(message);
								},
							}),
							new Promise<never>((_, reject) => {
								timeout = setTimeout(
									() => reject(new Error("The analysis took too long")),
									ANALYSIS_TIMEOUT_MS,
								);
							}),
						])
							.then(
								(result) => finish(commandId, { status: "succeeded", result }),
								(error) => finish(commandId, toFailure(error)),
							)
							.finally(() => {
								clearTimeout(timeout);
								running = undefined;
							});
					} else {
						try {
							const result = executeEditingCommand({
								editor,
								projectId,
								command,
							});
							finish(commandId, { status: "succeeded", result });
						} catch (error) {
							finish(commandId, toFailure(error));
						}
					}
				}

				ticker.after(completed ? 0 : 1000, poll);
			} catch {
				if (signal.aborted) return;
				setStatus("Reconectando con la IA…");
				ticker.after(2000, poll);
			}
		}

		void poll();
		return () => {
			controller.abort();
			ticker.stop();
			void fetch(endpoint, {
				method: "POST",
				headers,
				credentials,
				redirect: "error",
				keepalive: true,
				body: JSON.stringify({ action: "disconnect", sessionId, projectId }),
			}).catch(() => {});
		};
	}, [connection, editor, projectId]);

	function connect(event: FormEvent<HTMLFormElement>) {
		event.preventDefault();
		const token = new FormData(event.currentTarget).get("token");
		if (typeof token !== "string") return;
		setStatus("Connecting to editing API…");
		setConnection({ token, sessionId: crypto.randomUUID() });
	}

	return (
		<div className="border-border flex flex-wrap items-center gap-2 border-b px-3 py-1 text-sm">
			{connection ? (
				<Button
					variant="outline"
					size="sm"
					onClick={() => {
						setConnection(null);
						setStatus("IA desconectada");
					}}
				>
					Desconectar IA
				</Button>
			) : isAuto ? (
				<Button
					variant="outline"
					size="sm"
					onClick={() => {
						setStatus("");
						setConnection({ token: null, sessionId: crypto.randomUUID() });
					}}
				>
					Conectar IA
				</Button>
			) : (
				<form onSubmit={connect} className="flex items-center gap-2">
					<input
						aria-label="Editing API token"
						placeholder="Editing API token"
						type="password"
						name="token"
						autoComplete="off"
						pattern="[A-Za-z0-9_\-]{32,128}"
						required
						className="border-input bg-background h-7 rounded-sm border px-2"
					/>
					<Button type="submit" variant="outline" size="sm">
						Connect
					</Button>
				</form>
			)}
			<span className="text-muted-foreground" role="status">
				{status}
			</span>
		</div>
	);
}
