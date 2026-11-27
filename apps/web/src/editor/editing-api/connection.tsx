"use client";

import { useSearchParams } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { useEditor } from "@/editor/use-editor";
import { executeEditingCommand } from "./execute";
import { MAX_REQUEST_BYTES, pollResponse, type Completion } from "./protocol";

const endpoint = "/api/editing";

export function EditingApiConnection({ projectId }: { projectId: string }) {
	const enabled = useSearchParams().get("editing-api") === "1";
	return enabled ? <Connection key={projectId} projectId={projectId} /> : null;
}

function Connection({ projectId }: { projectId: string }) {
	const editor = useEditor();
	const [connection, setConnection] = useState<{
		token: string;
		sessionId: string;
	} | null>(null);
	const [status, setStatus] = useState("");

	useEffect(() => {
		if (!connection) return;
		const { token, sessionId } = connection;
		const controller = new AbortController();
		const { signal } = controller;
		const headers = {
			Authorization: `Bearer ${token}`,
			"Content-Type": "application/json",
		};
		let timer: ReturnType<typeof setTimeout>;
		let completed: { commandId: string; completion: Completion } | undefined;

		async function poll() {
			try {
				const response = await fetch(endpoint, {
					method: "POST",
					headers,
					credentials: "omit",
					redirect: "error",
					signal,
					body: JSON.stringify({
						action: "poll",
						sessionId,
						projectId,
						completed,
					}),
				});
				const payload = pollResponse.parse(await response.json());
				if (signal.aborted) return;
				if (response.status >= 500) throw new Error(payload.error);
				if (!response.ok) {
					setStatus(payload.error ?? "Could not connect to the editing API");
					setConnection(null);
					return;
				}

				setStatus("Editing API connected");
				completed = undefined;
				if (payload.delivery) {
					const { commandId, command } = payload.delivery;
					let completion: Completion;
					try {
						const result = executeEditingCommand({
							editor,
							projectId,
							command,
						});
						completion = { status: "succeeded", result };
						const reply = JSON.stringify({
							action: "poll",
							sessionId,
							projectId,
							completed: { commandId, completion },
						});
						if (
							new TextEncoder().encode(reply).byteLength > MAX_REQUEST_BYTES
						) {
							throw new Error(
								"The editor result exceeds the API response limit",
							);
						}
					} catch (error) {
						completion = {
							status: "failed",
							error:
								error instanceof Error
									? error.message.slice(0, 500)
									: "Editing command failed",
						};
					}
					completed = { commandId, completion };
				}

				timer = setTimeout(poll, completed ? 0 : 1000);
			} catch {
				if (signal.aborted) return;
				setStatus("Editing API reconnecting…");
				timer = setTimeout(poll, 2000);
			}
		}

		void poll();
		return () => {
			controller.abort();
			clearTimeout(timer);
			void fetch(endpoint, {
				method: "POST",
				headers,
				credentials: "omit",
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
						setStatus("Editing API disconnected");
					}}
				>
					Disconnect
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
