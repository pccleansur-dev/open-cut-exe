"use client";

import { type FormEvent, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

/** Solo se vuelve a rutas propias del editor, nunca a otra dirección. */
function destination() {
	const next = new URLSearchParams(window.location.search).get("next") ?? "";
	return /^\/(projects|editor\/[\w-]+)$/.test(next) ? next : "/projects";
}

export default function LoginPage() {
	const [error, setError] = useState("");
	const [isSending, setIsSending] = useState(false);

	async function submit(event: FormEvent<HTMLFormElement>) {
		event.preventDefault();
		const form = new FormData(event.currentTarget);
		setError("");
		setIsSending(true);
		try {
			const response = await fetch("/api/session", {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({
					username: form.get("username"),
					password: form.get("password"),
				}),
			});
			if (response.ok) {
				window.location.assign(destination());
				return;
			}
			const body = (await response.json().catch(() => null)) as {
				error?: string;
			} | null;
			setError(body?.error ?? "No se pudo iniciar sesión");
		} catch {
			setError("No hay conexión con el servidor");
		}
		setIsSending(false);
	}

	return (
		<main className="flex min-h-screen items-center justify-center p-6">
			<form
				method="post"
				onSubmit={submit}
				className="flex w-full max-w-xs flex-col gap-4"
			>
				<h1 className="text-xl font-semibold">Iniciar sesión</h1>
				<div className="flex flex-col gap-2">
					<Label htmlFor="username">Usuario</Label>
					<Input
						id="username"
						name="username"
						autoComplete="username"
						autoCapitalize="none"
						required
					/>
				</div>
				<div className="flex flex-col gap-2">
					<Label htmlFor="password">Contraseña</Label>
					<Input
						id="password"
						name="password"
						type="password"
						autoComplete="current-password"
						required
					/>
				</div>
				{error && (
					<p role="alert" className="text-destructive text-sm">
						{error}
					</p>
				)}
				<Button type="submit" disabled={isSending}>
					{isSending ? "Entrando..." : "Entrar"}
				</Button>
			</form>
		</main>
	);
}
