import { spawn } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { type NextRequest, NextResponse } from "next/server";

/**
 * Actualizaciones de la app instalada en Windows (lanzador sin .exe).
 * Solo existe cuando el servidor lo arranca el lanzador (OPENCUT_LAUNCHER=1) y solo acepta
 * peticiones locales: el servidor escucha en 127.0.0.1 y aquí se comprueba además el origen.
 */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const NOT_FOUND = NextResponse.json({ error: "No disponible" }, { status: 404 });

function isAllowed(request: NextRequest): boolean {
	if (process.env.OPENCUT_LAUNCHER !== "1" || !process.env.OPENCUT_HOME) return false;
	const host = request.headers.get("host") ?? "";
	if (!/^(127\.0\.0\.1|localhost):\d+$/.test(host)) return false;
	const origin = request.headers.get("origin");
	return !origin || new URL(origin).host === host;
}

function readState() {
	const home = process.env.OPENCUT_HOME as string;
	try {
		const current = JSON.parse(readFileSync(join(home, "current.json"), "utf8")).version;
		let state: Record<string, unknown> = { status: "idle" };
		try {
			state = JSON.parse(readFileSync(join(home, "update-state.json"), "utf8"));
		} catch {
			// Aún no se ha comprobado nada.
		}
		return { launcher: true, current, ...state };
	} catch {
		return { launcher: true, status: "idle" };
	}
}

function updateScript(): string {
	return join(process.env.OPENCUT_HOME as string, "launcher", "update.mjs");
}

function runUpdate(action: string, { wait }: { wait: boolean }): Promise<void> {
	return new Promise((resolve) => {
		const child = spawn(process.execPath, [updateScript(), action], {
			windowsHide: true,
			stdio: "ignore",
			detached: !wait,
			env: process.env,
		});
		if (wait) child.on("exit", () => resolve());
		else {
			child.unref();
			resolve();
		}
	});
}

export async function GET(request: NextRequest) {
	if (!isAllowed(request)) return NOT_FOUND;
	return NextResponse.json(readState());
}

export async function POST(request: NextRequest) {
	if (!isAllowed(request)) return NOT_FOUND;
	const { action } = (await request.json().catch(() => ({}))) as { action?: string };

	if (action === "check") {
		await runUpdate("check", { wait: true });
		return NextResponse.json(readState());
	}
	if (action === "download") {
		await runUpdate("download", { wait: false });
		return NextResponse.json({ ...readState(), status: "downloading", percent: 0 });
	}
	if (action === "restart") {
		const home = process.env.OPENCUT_HOME as string;
		await runUpdate("apply", { wait: true });
		// El lanzador ve esta marca cuando el servidor termina y lo vuelve a arrancar con la versión nueva.
		writeFileSync(join(home, "restart.flag"), String(Date.now()));
		setTimeout(() => process.exit(0), 400);
		return NextResponse.json({ ok: true });
	}
	return NextResponse.json({ error: "Acción desconocida" }, { status: 400 });
}
