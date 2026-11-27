import { createReadStream, existsSync, rmSync, statSync } from "node:fs";
import { basename, join } from "node:path";
import { Readable } from "node:stream";
import { type NextRequest, NextResponse } from "next/server";
import {
	inboxDirectory,
	phoneStatus,
	startPhoneReceiver,
	stopPhoneReceiver,
} from "@/lib/phone-transfer/receiver";

/**
 * Envío de clips del celular al PC (solo en la app instalada con el lanzador).
 * Igual que /api/desktop/update: solo acepta peticiones locales.
 */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const NOT_FOUND = () => NextResponse.json({ error: "No disponible" }, { status: 404 });

function isAllowed(request: NextRequest): boolean {
	if (process.env.OPENCUT_LAUNCHER !== "1" || !process.env.OPENCUT_HOME) return false;
	const host = request.headers.get("host") ?? "";
	if (!/^(127\.0\.0\.1|localhost):\d+$/.test(host)) return false;
	const origin = request.headers.get("origin");
	return !origin || new URL(origin).host === host;
}

function inboxFile(request: NextRequest): string | null {
	const name = request.nextUrl.searchParams.get("file");
	if (!name) return null;
	const path = join(inboxDirectory(process.env.OPENCUT_HOME as string), basename(name));
	return existsSync(path) ? path : null;
}

export async function GET(request: NextRequest) {
	if (!isAllowed(request)) return NOT_FOUND();
	const home = process.env.OPENCUT_HOME as string;

	if (request.nextUrl.searchParams.has("file")) {
		const path = inboxFile(request);
		if (!path) return NextResponse.json({ error: "No existe" }, { status: 404 });
		return new Response(Readable.toWeb(createReadStream(path)) as unknown as ReadableStream, {
			headers: {
				"Content-Type": "application/octet-stream",
				"Content-Length": String(statSync(path).size),
			},
		});
	}
	return NextResponse.json(phoneStatus(home));
}

export async function POST(request: NextRequest) {
	if (!isAllowed(request)) return NOT_FOUND();
	const home = process.env.OPENCUT_HOME as string;
	const { action } = (await request.json().catch(() => ({}))) as { action?: string };

	if (action === "start") {
		try {
			await startPhoneReceiver(home);
		} catch (error) {
			const message = error instanceof Error ? error.message : "No se pudo activar";
			return NextResponse.json({ error: message }, { status: 500 });
		}
		return NextResponse.json(phoneStatus(home));
	}
	if (action === "stop") {
		stopPhoneReceiver();
		return NextResponse.json(phoneStatus(home));
	}
	return NextResponse.json({ error: "Acción desconocida" }, { status: 400 });
}

/** Borra de la bandeja un archivo que ya se importó al proyecto. */
export async function DELETE(request: NextRequest) {
	if (!isAllowed(request)) return NOT_FOUND();
	const path = inboxFile(request);
	if (path) rmSync(path, { force: true });
	return NextResponse.json({ ok: true });
}
