"use client";

import { type FormEvent, useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
	Dialog,
	DialogBody,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";

const endpoint = "/api/users";

type ListedUser = { username: string; isAdmin: boolean; disabled: boolean };
type Credentials = { username: string; password: string };

/** Gestión de usuarios: solo aparece para el administrador. */
export function UsersButton() {
	const [users, setUsers] = useState<ListedUser[]>([]);
	const [isAdmin, setIsAdmin] = useState(false);
	const [isOpen, setIsOpen] = useState(false);
	const [isBusy, setIsBusy] = useState(false);
	const [credentials, setCredentials] = useState<Credentials | null>(null);
	const [confirming, setConfirming] = useState<string | null>(null);

	useEffect(() => {
		fetch("/api/session")
			.then((response) => response.json())
			.then((body: { isAdmin?: boolean }) => setIsAdmin(Boolean(body.isAdmin)))
			.catch(() => {});
	}, []);

	if (!isAdmin) return null;

	async function refresh() {
		const response = await fetch(endpoint);
		if (!response.ok) throw new Error("No se pudo cargar la lista");
		setUsers(((await response.json()) as { users: ListedUser[] }).users);
	}

	async function send({
		method,
		body,
	}: {
		method: "POST" | "PATCH" | "DELETE";
		body: Record<string, unknown>;
	}) {
		setIsBusy(true);
		setConfirming(null);
		let succeeded = false;
		try {
			const response = await fetch(endpoint, {
				method,
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify(body),
			});
			const result = (await response.json()) as {
				error?: string;
				username?: string;
				password?: string;
			};
			if (!response.ok) throw new Error(result.error);
			setCredentials(
				result.username && result.password
					? { username: result.username, password: result.password }
					: null,
			);
			await refresh();
			succeeded = true;
		} catch (error) {
			toast.error(
				error instanceof Error && error.message
					? error.message
					: "No se pudo guardar el cambio",
			);
		}
		setIsBusy(false);
		return succeeded;
	}

	async function create(event: FormEvent<HTMLFormElement>) {
		event.preventDefault();
		const form = event.currentTarget;
		const data = new FormData(form);
		const created = await send({
			method: "POST",
			body: {
				username: data.get("username"),
				password: data.get("password") || undefined,
			},
		});
		if (created) form.reset();
	}

	async function copy({ username, password }: Credentials) {
		try {
			await navigator.clipboard.writeText(
				`${window.location.origin}\nUsuario: ${username}\nContraseña: ${password}`,
			);
			toast.success("Datos copiados");
		} catch {
			toast.error("No se pudo copiar. Anotá los datos a mano.");
		}
	}

	return (
		<>
			<Button
				variant="outline"
				onClick={() => {
					setIsOpen(true);
					refresh().catch((error: Error) => toast.error(error.message));
				}}
			>
				Usuarios
			</Button>
			<Dialog
				open={isOpen}
				onOpenChange={(open) => {
					setIsOpen(open);
					// La contraseña se muestra una sola vez.
					if (!open) {
						setCredentials(null);
						setConfirming(null);
					}
				}}
			>
				<DialogContent className="max-w-xl">
					<DialogHeader>
						<DialogTitle>Usuarios</DialogTitle>
						<DialogDescription>
							Los cambios se aplican al instante. Los videos de cada usuario
							quedan en su computadora.
						</DialogDescription>
					</DialogHeader>
					<DialogBody className="max-h-[70vh] overflow-y-auto">
						<form onSubmit={create} className="flex flex-col gap-2 sm:flex-row">
							<Input
								name="username"
								placeholder="Usuario nuevo"
								aria-label="Usuario nuevo"
								autoCapitalize="none"
								autoComplete="off"
								required
							/>
							<Input
								name="password"
								placeholder="Contraseña (opcional)"
								aria-label="Contraseña"
								autoComplete="off"
								minLength={10}
							/>
							<Button type="submit" disabled={isBusy}>
								Crear
							</Button>
						</form>

						{credentials && (
							<div
								role="status"
								className="border-border flex flex-col gap-2 rounded-md border p-3 text-sm"
							>
								<p>
									Anotá estos datos: la contraseña no se vuelve a mostrar.
								</p>
								<p className="font-mono">
									{credentials.username} / {credentials.password}
								</p>
								<Button variant="outline" onClick={() => copy(credentials)}>
									Copiar datos de acceso
								</Button>
							</div>
						)}

						<ul className="flex flex-col">
							{users.map(({ username, isAdmin: isOwner, disabled }) => (
								<li
									key={username}
									className="border-border flex flex-wrap items-center justify-between gap-2 border-b py-2 text-sm last:border-b-0"
								>
									<span>
										{username}
										<span className="text-muted-foreground">
											{isOwner && " · administrador"}
											{disabled && " · suspendido"}
										</span>
									</span>
									{!isOwner && (
										<span className="flex gap-2">
											<Button
												variant="outline"
												size="sm"
												disabled={isBusy}
												onClick={() =>
													send({
														method: "PATCH",
														body: { username, resetPassword: true },
													})
												}
											>
												Nueva contraseña
											</Button>
											<Button
												variant="outline"
												size="sm"
												disabled={isBusy}
												onClick={() =>
													send({
														method: "PATCH",
														body: { username, disabled: !disabled },
													})
												}
											>
												{disabled ? "Reactivar" : "Suspender"}
											</Button>
											<Button
												variant={
													confirming === username ? "destructive" : "outline"
												}
												size="sm"
												disabled={isBusy}
												onClick={() =>
													confirming === username
														? send({ method: "DELETE", body: { username } })
														: setConfirming(username)
												}
											>
												{confirming === username
													? "Confirmar"
													: "Eliminar"}
											</Button>
										</span>
									)}
								</li>
							))}
						</ul>
					</DialogBody>
				</DialogContent>
			</Dialog>
		</>
	);
}
