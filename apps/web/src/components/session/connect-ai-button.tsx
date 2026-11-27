"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { aiInstructions } from "@/ai/instructions";
import { Button } from "@/components/ui/button";
import {
	Dialog,
	DialogBody,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@/components/ui/dialog";

const endpoint = "/api/ai-token";

/** Genera y anula el token con el que la IA del usuario edita sus proyectos. */
export function ConnectAiButton() {
	const [isAvailable, setIsAvailable] = useState(false);
	const [isOpen, setIsOpen] = useState(false);
	const [createdAt, setCreatedAt] = useState<string | null>(null);
	const [token, setToken] = useState<string | null>(null);
	const [isBusy, setIsBusy] = useState(false);

	useEffect(() => {
		fetch(endpoint)
			.then(async (response) => {
				if (!response.ok) return;
				const body = (await response.json()) as { createdAt: string | null };
				setCreatedAt(body.createdAt);
				setIsAvailable(true);
			})
			.catch(() => {});
	}, []);

	if (!isAvailable) return null;

	async function request(method: "POST" | "DELETE") {
		setIsBusy(true);
		try {
			const response = await fetch(endpoint, {
				method,
				headers: { "Content-Type": "application/json" },
			});
			if (!response.ok) throw new Error();
			const body = (await response.json()) as { token?: string };
			setToken(body.token ?? null);
			setCreatedAt(body.token ? new Date().toISOString() : null);
		} catch {
			toast.error("No se pudo actualizar el token");
		}
		setIsBusy(false);
	}

	async function copy({ value, label }: { value: string; label: string }) {
		try {
			await navigator.clipboard.writeText(value);
			toast.success(`${label} copiado`);
		} catch {
			toast.error("No se pudo copiar. Seleccioná el texto y copialo a mano.");
		}
	}

	const instructions = token
		? aiInstructions({ origin: window.location.origin, token })
		: "";

	return (
		<>
			<Button variant="outline" onClick={() => setIsOpen(true)}>
				Conectar mi IA
			</Button>
			<Dialog
				open={isOpen}
				onOpenChange={(open) => {
					setIsOpen(open);
					// El token se muestra una sola vez.
					if (!open) setToken(null);
				}}
			>
				<DialogContent className="max-w-xl">
					<DialogHeader>
						<DialogTitle>Conectar mi IA</DialogTitle>
						<DialogDescription>
							Quien tenga tu token puede editar y borrar clips del proyecto que
							tengas abierto, y pedir su transcripción y capturas del video.
						</DialogDescription>
					</DialogHeader>
					<DialogBody>
						{token ? (
							<div className="flex flex-col gap-2 text-sm">
								<p>
									Copiá las instrucciones y pegáselas a tu IA. Incluyen tu
									token, que no se vuelve a mostrar.
								</p>
								<textarea
									readOnly
									aria-label="Instrucciones para la IA"
									value={instructions}
									rows={10}
									className="border-input bg-background w-full rounded-md border p-2 font-mono text-xs"
								/>
								<p>Después, abrí el proyecto que querés editar.</p>
							</div>
						) : (
							<p className="text-sm">
								{createdAt
									? `Tenés un token activo, creado el ${new Date(createdAt).toLocaleString()}. Si generás otro, el anterior deja de funcionar.`
									: "Todavía no tenés un token."}
							</p>
						)}
					</DialogBody>
					<DialogFooter>
						{createdAt && (
							<Button
								variant="outline"
								disabled={isBusy}
								onClick={() => request("DELETE")}
							>
								Anular token
							</Button>
						)}
						{token ? (
							<>
								<Button
									variant="outline"
									onClick={() => copy({ value: token, label: "Token" })}
								>
									Copiar solo el token
								</Button>
								<Button
									onClick={() =>
										copy({ value: instructions, label: "Texto" })
									}
								>
									Copiar instrucciones
								</Button>
							</>
						) : (
							<Button disabled={isBusy} onClick={() => request("POST")}>
								{createdAt ? "Generar uno nuevo" : "Generar token"}
							</Button>
						)}
					</DialogFooter>
				</DialogContent>
			</Dialog>
		</>
	);
}
