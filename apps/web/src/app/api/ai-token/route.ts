import { type NextRequest, NextResponse } from "next/server";
import { createAiToken, getAiTokenDate, revokeAiToken } from "@/ai/token-store";
import { isAuthEnabled, readSession, SESSION_COOKIE } from "@/auth/access";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const headers = { "Cache-Control": "no-store" };

/** Solo la persona que inició sesión en el navegador administra su token. */
function sessionUser(request: NextRequest) {
	if (!isAuthEnabled()) return null;
	return readSession({ token: request.cookies.get(SESSION_COOKIE)?.value });
}

const denied = () =>
	NextResponse.json({ error: "No autorizado" }, { status: 401, headers });

export async function GET(request: NextRequest) {
	const username = sessionUser(request);
	if (!username) return denied();
	return NextResponse.json(
		{ createdAt: await getAiTokenDate({ username }) },
		{ headers },
	);
}

export async function POST(request: NextRequest) {
	const username = sessionUser(request);
	// Exigir JSON obliga a una consulta previa (CORS) a cualquier otro sitio que lo intente.
	if (
		!username ||
		!request.headers.get("content-type")?.startsWith("application/json")
	) {
		return denied();
	}
	return NextResponse.json(
		{ token: await createAiToken({ username }) },
		{ headers },
	);
}

export async function DELETE(request: NextRequest) {
	const username = sessionUser(request);
	if (!username) return denied();
	await revokeAiToken({ username });
	return NextResponse.json({ createdAt: null }, { headers });
}
