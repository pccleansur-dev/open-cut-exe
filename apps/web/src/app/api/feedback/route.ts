import { type NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { checkRateLimit } from "@/auth/rate-limit";
import { submitFeedback, MAX_MESSAGE_LENGTH } from "@/feedback";

const submitSchema = z.object({
	message: z
		.string()
		.min(1, "Message is required")
		.max(MAX_MESSAGE_LENGTH, "Message too long"),
});

export async function POST(request: NextRequest) {
	const { limited } = await checkRateLimit({ request });
	if (limited) {
		return NextResponse.json({ error: "Too many requests" }, { status: 429 });
	}

	const body = await request.json();
	const result = submitSchema.safeParse(body);

	if (!result.success) {
		return NextResponse.json(
			{ error: "Invalid input", details: result.error.flatten().fieldErrors },
			{ status: 400 },
		);
	}

	let entry: Awaited<ReturnType<typeof submitFeedback>>;
	try {
		entry = await submitFeedback(result.data);
	} catch {
		// Sin base de datos (modo local) no se puede guardar el comentario.
		return NextResponse.json(
			{ error: "Los comentarios no están disponibles en modo local" },
			{ status: 503 },
		);
	}
	return NextResponse.json({ entry }, { status: 201 });
}
