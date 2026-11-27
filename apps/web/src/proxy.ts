import { type NextRequest, NextResponse } from "next/server";
import { isAuthEnabled, readSession, SESSION_COOKIE } from "@/auth/access";

export function proxy(request: NextRequest) {
	if (!isAuthEnabled()) return NextResponse.next();

	const { pathname } = request.nextUrl;
	if (readSession({ token: request.cookies.get(SESSION_COOKIE)?.value })) {
		return NextResponse.next();
	}

	if (pathname.startsWith("/api/")) {
		return NextResponse.json({ error: "No autorizado" }, { status: 401 });
	}
	const login = request.nextUrl.clone();
	login.pathname = "/login";
	login.search = "";
	login.searchParams.set("next", pathname);
	return NextResponse.redirect(login);
}

export const config = {
	// Quedan abiertas solo la pantalla de entrada, su API, el chequeo de salud y los estáticos de Next.
	matcher: [
		"/((?!login$|api/session$|api/health$|_next/static|_next/image|favicon.ico$).*)",
	],
};
