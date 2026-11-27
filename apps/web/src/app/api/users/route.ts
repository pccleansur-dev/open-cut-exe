import { type NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { revokeAiToken } from "@/ai/token-store";
import { isAuthEnabled, readSession, SESSION_COOKIE } from "@/auth/access";
import {
	createUser,
	deleteUser,
	generatePassword,
	isAdmin,
	listUsers,
	setDisabled,
	setPassword,
	UserError,
} from "@/auth/user-store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const username = z.string().trim().toLowerCase().min(1).max(64);
const password = z.string().max(256).optional();
const creation = z.strictObject({ username, password });
const update = z.union([
	z.strictObject({ username, disabled: z.boolean() }),
	z.strictObject({ username, password, resetPassword: z.literal(true) }),
]);
const removal = z.strictObject({ username });

function reply(body: unknown, status = 200) {
	return NextResponse.json(body, {
		status,
		headers: { "Cache-Control": "no-store" },
	});
}

/** Solo un administrador con sesión. Los cambios exigen JSON, que obliga a CORS a otros sitios. */
function allowed(request: NextRequest, { isChange }: { isChange: boolean }) {
	if (!isAuthEnabled()) return false;
	const user = readSession({
		token: request.cookies.get(SESSION_COOKIE)?.value,
	});
	if (!user || !isAdmin({ username: user })) return false;
	return (
		!isChange ||
		Boolean(
			request.headers.get("content-type")?.startsWith("application/json"),
		)
	);
}

async function handle<T>(
	request: NextRequest,
	schema: z.ZodType<T>,
	action: (input: T) => Promise<unknown>,
) {
	if (!allowed(request, { isChange: true })) {
		return reply({ error: "No autorizado" }, 403);
	}
	const input = schema.safeParse(await request.json().catch(() => null));
	if (!input.success) return reply({ error: "Datos incompletos" }, 400);
	try {
		return reply(await action(input.data));
	} catch (error) {
		if (error instanceof UserError) {
			return reply({ error: error.message }, error.status);
		}
		console.error("Error al administrar usuarios", error);
		return reply({ error: "No se pudo guardar el cambio" }, 500);
	}
}

export function GET(request: NextRequest) {
	if (!allowed(request, { isChange: false })) {
		return reply({ error: "No autorizado" }, 403);
	}
	return reply({ users: listUsers() });
}

export function POST(request: NextRequest) {
	return handle(request, creation, async (input) => {
		const chosen = input.password || generatePassword();
		await createUser({ username: input.username, password: chosen });
		// Un nombre reutilizado no debe heredar el token de IA anterior.
		await revokeAiToken({ username: input.username });
		return { username: input.username, password: chosen };
	});
}

export function PATCH(request: NextRequest) {
	return handle(request, update, async (input) => {
		if ("disabled" in input) {
			setDisabled({ username: input.username, disabled: input.disabled });
			return { username: input.username };
		}
		const chosen = input.password || generatePassword();
		await setPassword({ username: input.username, password: chosen });
		await revokeAiToken({ username: input.username });
		return { username: input.username, password: chosen };
	});
}

export function DELETE(request: NextRequest) {
	return handle(request, removal, async (input) => {
		deleteUser({ username: input.username });
		await revokeAiToken({ username: input.username });
		return { username: input.username };
	});
}
