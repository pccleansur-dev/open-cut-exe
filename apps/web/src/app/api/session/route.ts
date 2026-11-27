import { type NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
	createSession,
	isAuthEnabled,
	readSession,
	SESSION_COOKIE,
	SESSION_SECONDS,
	verifyPassword,
} from "@/auth/access";
import { clearFailures, isBlocked, recordFailure } from "@/auth/login-limit";
import { isAdmin } from "@/auth/user-store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const credentials = z.object({
	username: z.string().trim().toLowerCase().min(1).max(64),
	password: z.string().min(1).max(256),
});

const cookieOptions = {
	httpOnly: true,
	sameSite: "lax",
	secure: process.env.NODE_ENV === "production",
	path: "/",
} as const;

export function GET(request: NextRequest) {
	const user = readSession({
		token: request.cookies.get(SESSION_COOKIE)?.value,
	});
	return NextResponse.json({
		enabled: isAuthEnabled(),
		user,
		isAdmin: Boolean(user && isAdmin({ username: user })),
	});
}

export async function POST(request: NextRequest) {
	const parsed = credentials.safeParse(await request.json().catch(() => null));
	if (!parsed.success) {
		return NextResponse.json({ error: "Datos incompletos" }, { status: 400 });
	}
	const { username, password } = parsed.data;

	const address =
		request.headers.get("cf-connecting-ip") ??
		request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
		"local";
	const byAddress = `${address}|${username}`;
	if (
		isBlocked({ key: byAddress, max: 5 }) ||
		isBlocked({ key: username, max: 30 })
	) {
		return NextResponse.json(
			{ error: "Demasiados intentos. Probá de nuevo en 15 minutos." },
			{ status: 429 },
		);
	}

	// El intento se cuenta antes de verificar, para frenar también los pedidos en paralelo.
	recordFailure({ key: byAddress });
	recordFailure({ key: username });
	if (!(await verifyPassword({ username, password }))) {
		return NextResponse.json(
			{ error: "Usuario o contraseña incorrectos" },
			{ status: 401 },
		);
	}
	clearFailures(byAddress);
	clearFailures(username);

	const token = createSession({ username });
	if (!token) {
		return NextResponse.json(
			{ error: "El acceso no está configurado en el servidor" },
			{ status: 503 },
		);
	}
	const response = NextResponse.json({ user: username });
	response.cookies.set(SESSION_COOKIE, token, {
		...cookieOptions,
		maxAge: SESSION_SECONDS,
	});
	return response;
}

export function DELETE() {
	const response = NextResponse.json({ user: null });
	response.cookies.set(SESSION_COOKIE, "", { ...cookieOptions, maxAge: 0 });
	return response;
}
