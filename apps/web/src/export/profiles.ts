/**
 * Perfiles de exportación por plataforma.
 *
 * Los valores salen de lo que cada plataforma publica (ver `sources`), no de
 * lo que elija el usuario. Cada dato indica de dónde viene:
 *  - "official": página oficial de la plataforma, leída directamente.
 *  - "official-summary": documentación oficial, pero solo se pudo leer a través
 *    de un resumen de buscador (la página no cargó).
 *  - "convention": práctica habitual de la industria, la plataforma no la publica.
 *  - "recommendation": valor elegido por nosotros dentro de los límites oficiales.
 *
 * Revisión de las especificaciones: noviembre de 2026. Las plataformas las
 * cambian con frecuencia: vuelve a comprobar las fuentes antes de depender de ellas.
 */

export type ExportPlatform = "tiktok" | "instagram" | "facebook" | "youtube";

export type SpecOrigin =
	| "official"
	| "official-summary"
	| "convention"
	| "recommendation";

export interface ExportProfileSource {
	label: string;
	url: string;
	origin: SpecOrigin;
}

export interface ExportProfile {
	id: string;
	platform: ExportPlatform;
	platformLabel: string;
	name: string;
	description: string;
	/** Tamaño recomendado en píxeles. */
	width: number;
	height: number;
	/** Rango de proporciones (ancho / alto) que la plataforma acepta. */
	acceptedRatio?: { min: number; max: number };
	minWidth?: number;
	maxWidth?: number;
	fps: number;
	fpsRange?: [number, number];
	videoBitrateMbps: number;
	audioBitrateKbps: number;
	audioSampleRate: number;
	/** Distancia entre fotogramas clave, en segundos. */
	keyFrameIntervalSeconds: number;
	maxDurationSeconds: number | null;
	maxFileSizeMB: number | null;
	/** De dónde sale cada dato clave. */
	origins: {
		resolution: SpecOrigin;
		duration: SpecOrigin | null;
		bitrate: SpecOrigin;
		fileSize: SpecOrigin | null;
	};
	notes: string[];
	sources: ExportProfileSource[];
}

const RATIO_9_16 = 9 / 16;

const TIKTOK_API: ExportProfileSource = {
	label: "TikTok for Developers: Content Posting API (restricciones de video)",
	url: "https://developers.tiktok.com/doc/content-posting-api-media-transfer-guide",
	origin: "official",
};
const IG_REEL_HELP: ExportProfileSource = {
	label: "Instagram Help Center: requisitos de un Reel",
	url: "https://help.instagram.com/1038071743007909",
	origin: "official-summary",
};
const IG_GRAPH_API: ExportProfileSource = {
	label: "Meta for Developers: Instagram Graph API (IG User Media)",
	url: "https://developers.facebook.com/docs/instagram-platform/instagram-graph-api/reference/ig-user/media",
	origin: "official-summary",
};
const FB_REELS_API: ExportProfileSource = {
	label: "Meta for Developers: Reels Publishing API (Facebook)",
	url: "https://developers.facebook.com/documentation/video-api/guides/reels-publishing",
	origin: "official",
};
const FB_ADS_VIDEO: ExportProfileSource = {
	label: "Meta: guía de anuncios, video en Feed",
	url: "https://www.facebook.com/business/ads-guide/update/video",
	origin: "official",
};
const YT_ENCODING: ExportProfileSource = {
	label: "YouTube: ajustes de codificación recomendados para subir",
	url: "https://support.google.com/youtube/answer/1722171",
	origin: "official",
};
const YT_SHORTS: ExportProfileSource = {
	label: "YouTube: Shorts de hasta tres minutos",
	url: "https://support.google.com/youtube/answer/15424877",
	origin: "official",
};

export const EXPORT_PROFILES: ExportProfile[] = [
	{
		id: "tiktok",
		platform: "tiktok",
		platformLabel: "TikTok",
		name: "TikTok",
		description: "Video vertical 9:16",
		width: 1080,
		height: 1920,
		minWidth: 360,
		maxWidth: 4096,
		fps: 30,
		fpsRange: [23, 60],
		videoBitrateMbps: 8,
		audioBitrateKbps: 192,
		audioSampleRate: 48000,
		keyFrameIntervalSeconds: 2,
		maxDurationSeconds: 180,
		maxFileSizeMB: 4096,
		origins: {
			resolution: "convention",
			duration: "official",
			bitrate: "recommendation",
			fileSize: "official",
		},
		notes: [
			"TikTok no publica un bitrate ni una proporción obligatoria: 1080x1920 (9:16) es la práctica habitual.",
			"Todos los creadores pueden publicar 3 minutos; algunas cuentas llegan a 5 o 10.",
			"El límite de 4 GB es el de la API de publicación; la app puede ser más estricta.",
		],
		sources: [TIKTOK_API],
	},
	{
		id: "instagram-reels",
		platform: "instagram",
		platformLabel: "Instagram Reels",
		name: "Instagram Reels",
		description: "Reel vertical 9:16",
		width: 1080,
		height: 1920,
		acceptedRatio: { min: RATIO_9_16, max: 1.91 },
		minWidth: 720,
		maxWidth: 1920,
		fps: 30,
		fpsRange: [23, 60],
		videoBitrateMbps: 8,
		audioBitrateKbps: 128,
		audioSampleRate: 48000,
		keyFrameIntervalSeconds: 2,
		maxDurationSeconds: 180,
		maxFileSizeMB: 300,
		origins: {
			resolution: "official-summary",
			duration: "official-summary",
			bitrate: "recommendation",
			fileSize: "official-summary",
		},
		notes: [
			"Instagram acepta proporciones entre 1,91:1 y 9:16, mínimo 720 px de ancho y 30 fps.",
			"Se pueden subir Reels más largos (hasta 20 min en la app), pero los de más de 3 min no se recomiendan a audiencias nuevas.",
			"Tope de 25 Mbps de video y 300 MB según la API de Meta: usamos 8 Mbps, muy por debajo.",
			"No pude abrir las páginas de ayuda de Instagram directamente: estos datos vienen de un resumen de ellas.",
		],
		sources: [IG_REEL_HELP, IG_GRAPH_API],
	},
	{
		id: "instagram-feed",
		platform: "instagram",
		platformLabel: "Instagram Feed",
		name: "Instagram Feed (4:5)",
		description: "Publicación vertical 4:5",
		width: 1080,
		height: 1350,
		acceptedRatio: { min: RATIO_9_16, max: 1.91 },
		minWidth: 720,
		maxWidth: 1920,
		fps: 30,
		fpsRange: [23, 60],
		videoBitrateMbps: 8,
		audioBitrateKbps: 128,
		audioSampleRate: 48000,
		keyFrameIntervalSeconds: 2,
		maxDurationSeconds: null,
		maxFileSizeMB: 300,
		origins: {
			resolution: "convention",
			duration: null,
			bitrate: "recommendation",
			fileSize: "official-summary",
		},
		notes: [
			"1080x1350 (4:5) es la medida habitual para el feed; Instagram no la publica como obligatoria.",
			"No hay una duración máxima confirmada en fuentes oficiales para video del feed.",
		],
		sources: [IG_REEL_HELP, IG_GRAPH_API],
	},
	{
		id: "instagram-stories",
		platform: "instagram",
		platformLabel: "Instagram Stories",
		name: "Instagram Stories",
		description: "Historia vertical 9:16",
		width: 1080,
		height: 1920,
		acceptedRatio: { min: RATIO_9_16, max: 1.91 },
		minWidth: 720,
		maxWidth: 1920,
		fps: 30,
		fpsRange: [23, 60],
		videoBitrateMbps: 6,
		audioBitrateKbps: 128,
		audioSampleRate: 48000,
		keyFrameIntervalSeconds: 2,
		maxDurationSeconds: 60,
		maxFileSizeMB: 300,
		origins: {
			resolution: "convention",
			duration: "convention",
			bitrate: "recommendation",
			fileSize: "official-summary",
		},
		notes: [
			"Las historias se parten en tarjetas de 15 s; 60 s es el máximo que citan guías de terceros, no una fuente oficial.",
		],
		sources: [IG_GRAPH_API],
	},
	{
		id: "facebook-reels",
		platform: "facebook",
		platformLabel: "Facebook Reels",
		name: "Facebook Reels",
		description: "Reel vertical 9:16",
		width: 1080,
		height: 1920,
		acceptedRatio: { min: RATIO_9_16, max: 16 / 9 },
		minWidth: 540,
		fps: 30,
		fpsRange: [24, 60],
		videoBitrateMbps: 8,
		audioBitrateKbps: 128,
		audioSampleRate: 48000,
		keyFrameIntervalSeconds: 2,
		maxDurationSeconds: 90,
		maxFileSizeMB: null,
		origins: {
			resolution: "official",
			duration: "official",
			bitrate: "recommendation",
			fileSize: null,
		},
		notes: [
			"Meta recomienda 1080x1920 (mínimo 540x960), de 24 a 60 fps, H.264, AAC-LC estéreo a 48 kHz y GOP cerrado de 2 a 5 s.",
			"La API admite de 3 a 90 s; un Reel publicado como historia no puede pasar de 60 s.",
			"Meta también ha dicho que los Reels de Facebook no tendrán límite de duración; la fuente más reciente es la API, de ahí los 90 s.",
		],
		sources: [FB_REELS_API],
	},
	{
		id: "facebook-feed",
		platform: "facebook",
		platformLabel: "Facebook Feed",
		name: "Facebook Feed (4:5)",
		description: "Video vertical 4:5 en el feed",
		width: 1440,
		height: 1800,
		acceptedRatio: { min: RATIO_9_16, max: 16 / 9 },
		minWidth: 120,
		fps: 30,
		videoBitrateMbps: 10,
		audioBitrateKbps: 128,
		audioSampleRate: 48000,
		keyFrameIntervalSeconds: 2,
		maxDurationSeconds: 241 * 60,
		maxFileSizeMB: 4096,
		origins: {
			resolution: "official",
			duration: "official",
			bitrate: "recommendation",
			fileSize: "official",
		},
		notes: [
			"La guía de anuncios de Meta indica 4:5 a 1440x1800, H.264, AAC estéreo de 128 kbps o más, hasta 241 min y 4 GB.",
			"Son las especificaciones de anuncios en el feed; para publicaciones orgánicas Meta no publica una tabla distinta.",
		],
		sources: [FB_ADS_VIDEO],
	},
	{
		id: "youtube-shorts",
		platform: "youtube",
		platformLabel: "YouTube Shorts",
		name: "YouTube Shorts",
		description: "Short vertical (hasta 3 min)",
		width: 1080,
		height: 1920,
		acceptedRatio: { min: RATIO_9_16, max: 1 },
		fps: 30,
		videoBitrateMbps: 8,
		audioBitrateKbps: 192,
		audioSampleRate: 48000,
		keyFrameIntervalSeconds: 0.5,
		maxDurationSeconds: 180,
		maxFileSizeMB: null,
		origins: {
			resolution: "convention",
			duration: "official",
			bitrate: "official",
			fileSize: null,
		},
		notes: [
			"Un video cuadrado o vertical de hasta 3 minutos se publica como Short; uno horizontal no lo será.",
			"YouTube no fija un tamaño para Shorts: 1080x1920 es lo habitual. Para bitrate usa su tabla de 1080p: 8 Mbps a 24-30 fps (12 Mbps a 48-60 fps).",
			"YouTube recomienda audio AAC-LC estéreo a 48 kHz y 384 kbps, pero el AAC del navegador no pasa de 192 kbps: es lo que se exporta (comprobado).",
			"Video H.264 High, fotograma clave cada medio segundo, BT.709 y MP4 con el índice al inicio.",
		],
		sources: [YT_SHORTS, YT_ENCODING],
	},
	{
		id: "youtube-1080p",
		platform: "youtube",
		platformLabel: "YouTube",
		name: "YouTube 1080p",
		description: "Video horizontal 16:9 Full HD",
		width: 1920,
		height: 1080,
		fps: 30,
		videoBitrateMbps: 8,
		audioBitrateKbps: 192,
		audioSampleRate: 48000,
		keyFrameIntervalSeconds: 0.5,
		maxDurationSeconds: null,
		maxFileSizeMB: null,
		origins: {
			resolution: "official",
			duration: null,
			bitrate: "official",
			fileSize: null,
		},
		notes: [
			"Tabla oficial para 1080p SDR: 8 Mbps a 24-30 fps y 12 Mbps a 48-60 fps.",
			"YouTube recomienda audio AAC-LC estéreo a 48 kHz y 384 kbps, pero el AAC del navegador no pasa de 192 kbps: es lo que se exporta (comprobado).",
			"Video H.264 High, fotograma clave cada medio segundo, BT.709 y MP4 con el índice al inicio.",
		],
		sources: [YT_ENCODING],
	},
	{
		id: "youtube-4k",
		platform: "youtube",
		platformLabel: "YouTube",
		name: "YouTube 4K",
		description: "Video horizontal 16:9 Ultra HD",
		width: 3840,
		height: 2160,
		fps: 30,
		videoBitrateMbps: 40,
		audioBitrateKbps: 192,
		audioSampleRate: 48000,
		keyFrameIntervalSeconds: 0.5,
		maxDurationSeconds: null,
		maxFileSizeMB: null,
		origins: {
			resolution: "official",
			duration: null,
			bitrate: "official",
			fileSize: null,
		},
		notes: [
			"Tabla oficial para 2160p SDR: 35 a 45 Mbps a 24-30 fps (usamos 40) y 53 a 68 Mbps a 48-60 fps.",
			"Exportar en 4K desde el navegador es lento y pesado; hace falta un lienzo de 3840x2160.",
			"El audio se exporta a 192 kbps (YouTube recomienda 384): es el máximo del AAC del navegador.",
		],
		sources: [YT_ENCODING],
	},
];

export function getExportProfile(id: string): ExportProfile | undefined {
	return EXPORT_PROFILES.find((profile) => profile.id === id);
}

export const EXPORT_FPS_CHOICES = [30, 60] as const;
export type ExportFpsChoice = (typeof EXPORT_FPS_CHOICES)[number];

/**
 * Bitrate de video a 60 fps. YouTube publica su tabla (1080p: 12 Mbps; 4K: 53 a 68 Mbps,
 * usamos 60). Las demás plataformas no publican un valor: se sube en proporción al de
 * 30 fps y siempre por debajo de sus topes.
 */
const BITRATE_60_MBPS: Record<string, { mbps: number; origin: SpecOrigin }> = {
	tiktok: { mbps: 12, origin: "recommendation" },
	"instagram-reels": { mbps: 12, origin: "recommendation" },
	"instagram-feed": { mbps: 12, origin: "recommendation" },
	"instagram-stories": { mbps: 9, origin: "recommendation" },
	"facebook-reels": { mbps: 12, origin: "recommendation" },
	"facebook-feed": { mbps: 15, origin: "recommendation" },
	"youtube-shorts": { mbps: 12, origin: "official" },
	"youtube-1080p": { mbps: 12, origin: "official" },
	"youtube-4k": { mbps: 60, origin: "official" },
};

/** ¿La plataforma admite exportar a estos fotogramas por segundo? */
export function profileSupportsFps({
	profile,
	fps,
}: {
	profile: ExportProfile;
	fps: number;
}): boolean {
	if (!profile.fpsRange) return true;
	return fps >= profile.fpsRange[0] && fps <= profile.fpsRange[1];
}

/** Ajustes de video del perfil para los fps elegidos. */
export function resolveProfileVideo({
	profile,
	fps,
}: {
	profile: ExportProfile;
	fps: ExportFpsChoice;
}): { fps: number; videoBitrateMbps: number; bitrateOrigin: SpecOrigin } {
	if (fps === 60) {
		const high = BITRATE_60_MBPS[profile.id];
		return {
			fps: 60,
			videoBitrateMbps: high?.mbps ?? profile.videoBitrateMbps * 1.5,
			bitrateOrigin: high?.origin ?? "recommendation",
		};
	}
	return {
		fps: profile.fps,
		videoBitrateMbps: profile.videoBitrateMbps,
		bitrateOrigin: profile.origins.bitrate,
	};
}

export interface ProfileCheck {
	level: "ok" | "warning";
	message: string;
}

/** Compara el proyecto con lo que pide la plataforma y devuelve avisos. */
export function checkProfile({
	profile,
	canvasWidth,
	canvasHeight,
	durationSeconds,
	projectFps,
	fps,
}: {
	profile: ExportProfile;
	canvasWidth: number;
	canvasHeight: number;
	durationSeconds: number;
	projectFps: number;
	fps: ExportFpsChoice;
}): ProfileCheck[] {
	const checks: ProfileCheck[] = [];
	const video = resolveProfileVideo({ profile, fps });
	const ratio = canvasWidth / canvasHeight;
	const target = profile.width / profile.height;

	if (Math.abs(ratio - target) < 0.01) {
		checks.push({
			level: "ok",
			message: `Proporción ${canvasWidth}×${canvasHeight}: correcta.`,
		});
	} else if (
		profile.acceptedRatio &&
		ratio >= profile.acceptedRatio.min - 0.01 &&
		ratio <= profile.acceptedRatio.max + 0.01
	) {
		checks.push({
			level: "warning",
			message: `El lienzo es ${canvasWidth}×${canvasHeight}. La plataforma lo acepta, pero lo ideal es ${profile.width}×${profile.height}.`,
		});
	} else {
		checks.push({
			level: "warning",
			message: `El lienzo (${canvasWidth}×${canvasHeight}) no encaja: este perfil pide ${profile.width}×${profile.height}. Cambia el tamaño del lienzo del proyecto.`,
		});
	}

	if (profile.minWidth && canvasWidth < profile.minWidth) {
		checks.push({
			level: "warning",
			message: `El ancho (${canvasWidth} px) es menor que el mínimo de la plataforma (${profile.minWidth} px).`,
		});
	}
	if (profile.maxWidth && canvasWidth > profile.maxWidth) {
		checks.push({
			level: "warning",
			message: `El ancho (${canvasWidth} px) supera el máximo de la plataforma (${profile.maxWidth} px).`,
		});
	}

	if (profile.maxDurationSeconds !== null) {
		if (durationSeconds > profile.maxDurationSeconds) {
			checks.push({
				level: "warning",
				message: `Dura ${formatDuration(durationSeconds)} y el máximo es ${formatDuration(profile.maxDurationSeconds)}.`,
			});
		} else {
			checks.push({
				level: "ok",
				message: `Duración ${formatDuration(durationSeconds)} (máximo ${formatDuration(profile.maxDurationSeconds)}).`,
			});
		}
	}

	const estimatedMB = estimateFileSizeMB({ profile, durationSeconds, fps });
	if (profile.maxFileSizeMB !== null && estimatedMB > profile.maxFileSizeMB) {
		checks.push({
			level: "warning",
			message: `Pesaría unos ${Math.round(estimatedMB)} MB y el límite es ${profile.maxFileSizeMB} MB.`,
		});
	}

	if (!profileSupportsFps({ profile, fps: video.fps })) {
		checks.push({
			level: "warning",
			message: `La plataforma admite ${profile.fpsRange?.[0]}–${profile.fpsRange?.[1]} fps y elegiste ${video.fps}.`,
		});
	}

	if (Math.abs(projectFps - video.fps) > 0.5) {
		checks.push({
			level: "ok",
			message: `El proyecto va a ${projectFps} fps; se exportará a ${video.fps} fps.`,
		});
	}

	if (video.fps > projectFps + 0.5) {
		checks.push({
			level: "ok",
			message:
				"A más fps se animan con más suavidad las transiciones, textos y efectos. El video grabado solo gana fluidez si ya se grabó a esos fps; si no, se repiten fotogramas.",
		});
	}

	if (profile.id === "youtube-4k" && video.fps === 60) {
		checks.push({
			level: "warning",
			message:
				"4K a 60 fps es muy exigente: el codificador del navegador puede rechazarlo según tu equipo y tardará bastante.",
		});
	}

	return checks;
}

export function estimateFileSizeMB({
	profile,
	durationSeconds,
	fps = 30,
}: {
	profile: ExportProfile;
	durationSeconds: number;
	fps?: ExportFpsChoice;
}): number {
	const { videoBitrateMbps } = resolveProfileVideo({ profile, fps });
	return ((videoBitrateMbps * 1000 + profile.audioBitrateKbps) * durationSeconds) / 8 / 1000;
}

function formatDuration(seconds: number): string {
	if (seconds >= 3600) return `${(seconds / 3600).toFixed(1)} h`;
	if (seconds >= 60) {
		const minutes = Math.floor(seconds / 60);
		const rest = Math.round(seconds - minutes * 60);
		return rest === 0 ? `${minutes} min` : `${minutes} min ${rest} s`;
	}
	return `${seconds.toFixed(1)} s`;
}
