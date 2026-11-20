import { z } from "zod";

/**
 * Modo local: la app arranca sin base de datos, Redis ni claves de terceros.
 * Cada servicio es opcional; si falta, la parte que depende de él avisa de que
 * no está disponible (ver `localServices`), pero el editor funciona igual.
 */
const PLACEHOLDER = /^(your_|changeme|local$)/i;

const webEnvSchema = z.object({
	// Node
	NODE_ENV: z.enum(["development", "production", "test"]),
	ANALYZE: z.string().optional(),
	NEXT_RUNTIME: z.enum(["nodejs", "edge"]).optional(),

	// Public
	NEXT_PUBLIC_SITE_URL: z.url().default("http://localhost:3000"),
	NEXT_PUBLIC_MARBLE_API_URL: z.url().default("http://localhost:3000"),

	// Server (todos opcionales en modo local)
	DATABASE_URL: z
		.string()
		.refine(
			(url) => url.startsWith("postgres://") || url.startsWith("postgresql://"),
			"DATABASE_URL must be a postgres:// or postgresql:// URL",
		)
		.default("postgresql://opencut:opencut@localhost:5432/opencut"),

	BETTER_AUTH_SECRET: z.string().default("local-mode-secret"),
	UPSTASH_REDIS_REST_URL: z.url().optional(),
	UPSTASH_REDIS_REST_TOKEN: z.string().optional(),
	MARBLE_WORKSPACE_KEY: z.string().default("local"),
	FREESOUND_CLIENT_ID: z.string().optional(),
	FREESOUND_API_KEY: z.string().optional(),
});

export type WebEnv = z.infer<typeof webEnvSchema>;

export const webEnv = webEnvSchema.parse(process.env);

function isConfigured(value: string | undefined): boolean {
	return Boolean(value && value.trim() && !PLACEHOLDER.test(value.trim()));
}

/** Qué servicios externos están realmente configurados (valores de ejemplo no cuentan). */
export const localServices = {
	/** Limitador de peticiones (Redis). Sin él, no se limita nada. */
	redis:
		isConfigured(webEnv.UPSTASH_REDIS_REST_URL) &&
		isConfigured(webEnv.UPSTASH_REDIS_REST_TOKEN),
	/** Biblioteca de sonidos de Freesound: necesita internet y clave propia. */
	sounds:
		isConfigured(webEnv.FREESOUND_CLIENT_ID) &&
		isConfigured(webEnv.FREESOUND_API_KEY),
};
