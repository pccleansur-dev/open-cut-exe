"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

/**
 * Botón "Celular" del panel de medios: muestra un QR para mandar fotos, videos y audios del
 * teléfono al PC por la red local. Solo aparece en la app instalada con el lanzador de Windows.
 */

const ENDPOINT = "/api/desktop/phone";

type PhoneStatus = {
	running: boolean;
	url?: string;
	qrSvg?: string | null;
	expiresAt?: number;
	files: Array<{ name: string; size: number; modified: number }>;
};

async function request(method: "GET" | "POST" | "DELETE", init?: { action?: string; file?: string }) {
	const url = init?.file ? `${ENDPOINT}?file=${encodeURIComponent(init.file)}` : ENDPOINT;
	return fetch(url, {
		method,
		cache: "no-store",
		...(init?.action && {
			headers: { "Content-Type": "application/json" },
			body: JSON.stringify({ action: init.action }),
		}),
	});
}

export function PhoneTransferButton({ onFiles }: { onFiles: (files: File[]) => Promise<void> | void }) {
	const [available, setAvailable] = useState(false);
	const [open, setOpen] = useState(false);
	const [status, setStatus] = useState<PhoneStatus | null>(null);
	const [error, setError] = useState("");
	const importing = useRef(new Set<string>());

	const refresh = useCallback(async () => {
		try {
			const response = await request("GET");
			if (!response.ok) return null;
			const next = (await response.json()) as PhoneStatus;
			setStatus(next);
			return next;
		} catch {
			return null;
		}
	}, []);

	// Solo existe en la app instalada: en el navegador la ruta responde 404 y el botón no se muestra.
	useEffect(() => {
		void request("GET").then(async (response) => {
			setAvailable(response.ok);
			if (response.ok) setStatus(await response.json());
		});
	}, []);

	const importFiles = useCallback(
		async (names: string[]) => {
			const fresh = names.filter((name) => !importing.current.has(name));
			if (fresh.length === 0) return;
			for (const name of fresh) importing.current.add(name);
			const files: File[] = [];
			for (const name of fresh) {
				const response = await request("GET", { file: name });
				if (!response.ok) continue;
				const blob = await response.blob();
				files.push(new File([blob], name, { type: guessType(name) }));
			}
			if (files.length > 0) await onFiles(files);
			// Ya están en el proyecto: se liberan de la bandeja para no repetirlos ni ocupar disco.
			for (const name of fresh) await request("DELETE", { file: name });
			for (const name of fresh) importing.current.delete(name);
			await refresh();
		},
		[onFiles, refresh],
	);

	// Mientras el panel está encendido, se revisa la bandeja cada pocos segundos.
	useEffect(() => {
		if (!available || !status?.running) return;
		const timer = window.setInterval(async () => {
			const next = await refresh();
			if (next?.running && next.files.length > 0) {
				// Un archivo en subida puede estar incompleto: se espera a que deje de crecer.
				const stable = next.files.filter((file) => Date.now() - file.modified > 2500);
				await importFiles(stable.map((file) => file.name));
			}
		}, 2000);
		return () => window.clearInterval(timer);
	}, [available, status?.running, refresh, importFiles]);

	if (!available) return null;

	const toggle = async (action: "start" | "stop") => {
		setError("");
		const response = await request("POST", { action });
		const body = await response.json();
		if (!response.ok) setError(body.error ?? "No se pudo activar");
		else setStatus(body);
	};

	return (
		<Popover
			open={open}
			onOpenChange={(next) => {
				setOpen(next);
				if (next) void refresh();
			}}
		>
			<PopoverTrigger asChild>
				<Button size="sm" variant="ghost" title="Enviar clips desde el celular">
					Celular
				</Button>
			</PopoverTrigger>
			<PopoverContent align="end" className="w-72 space-y-3">
				{status?.running && status.qrSvg ? (
					<>
						<div
							className="mx-auto w-48 rounded bg-white p-1 [&>svg]:h-auto [&>svg]:w-full"
							// SVG generado por nuestro propio servidor local.
							// biome-ignore lint/security/noDangerouslySetInnerHtml: contenido propio
							dangerouslySetInnerHTML={{ __html: status.qrSvg }}
						/>
						<p className="text-muted-foreground text-xs">
							Escanea el código con la cámara del celular (conectado al mismo Wi‑Fi que este PC) y elige
							los archivos. Aparecerán solos en tus medios. Se apaga en 15 minutos.
						</p>
						<Button size="sm" variant="outline" className="w-full" onClick={() => void toggle("stop")}>
							Apagar
						</Button>
					</>
				) : (
					<>
						<p className="text-muted-foreground text-xs">
							Pasa fotos, videos y audios del celular a este PC por el Wi‑Fi, sin cables ni cuentas. La
							primera vez Windows puede pedir permiso para la red: elige “Redes privadas”.
						</p>
						<Button size="sm" className="w-full" onClick={() => void toggle("start")}>
							Activar
						</Button>
					</>
				)}
				{error && <p className="text-destructive text-xs">{error}</p>}
			</PopoverContent>
		</Popover>
	);
}

function guessType(name: string): string {
	const extension = name.split(".").pop()?.toLowerCase() ?? "";
	const types: Record<string, string> = {
		mp4: "video/mp4", mov: "video/quicktime", m4v: "video/mp4", webm: "video/webm",
		mkv: "video/x-matroska", avi: "video/x-msvideo", "3gp": "video/3gpp",
		jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp", gif: "image/gif",
		mp3: "audio/mpeg", m4a: "audio/mp4", wav: "audio/wav", aac: "audio/aac", ogg: "audio/ogg", flac: "audio/flac",
	};
	return types[extension] ?? "";
}
