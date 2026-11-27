"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";

/** Solo aparece cuando el servidor exige iniciar sesión. */
export function LogoutButton() {
	const [user, setUser] = useState<string | null>(null);

	useEffect(() => {
		fetch("/api/session")
			.then((response) => response.json())
			.then((body: { user: string | null }) => setUser(body.user))
			.catch(() => {});
	}, []);

	if (!user) return null;

	async function logout() {
		await fetch("/api/session", { method: "DELETE" });
		window.location.assign("/login");
	}

	return (
		<Button variant="outline" onClick={logout} title={`Sesión de ${user}`}>
			Salir
		</Button>
	);
}
