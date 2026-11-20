/**
 * Worker de detección de caras.
 * Usa detección zero-shot (OWL-ViT) de transformers.js con la etiqueta
 * "human face" para ubicar las caras de una imagen y devolver sus recuadros.
 * El difuminado se hace después en el hilo principal sobre un canvas.
 * Mismo patrón que services/background-removal/worker.ts.
 */
import { pipeline, RawImage } from "@huggingface/transformers";

const MODEL_ID = "Xenova/owlvit-base-patch32";
const LABELS = ["human face"];
const THRESHOLD = 0.1;

interface Detection {
	score: number;
	box: { xmin: number; ymin: number; xmax: number; ymax: number };
}

// Tipo laxo del detector para evitar el union gigante de la sobrecarga tipada
// de pipeline() (TS2590). Mismo truco que el worker de transcripción.
type Detector = (
	image: unknown,
	candidateLabels: string[],
	options: { threshold: number },
) => Promise<Detection[]>;

type CreatePipeline = (
	task: string,
	model: string,
	options: Record<string, unknown>,
) => Promise<Detector>;

export interface FaceBox {
	x: number;
	y: number;
	w: number;
	h: number;
	score: number;
}

export type WorkerMessage =
	| { type: "init" }
	| { type: "detect"; blob: Blob };

export type WorkerResponse =
	| { type: "init-progress"; progress: number }
	| { type: "init-complete" }
	| { type: "error"; error: string }
	| { type: "done"; boxes: FaceBox[]; width: number; height: number };

let detector: Detector | null = null;
let lastReportedProgress = -1;
const fileBytes = new Map<string, { loaded: number; total: number }>();

self.onmessage = async (event: MessageEvent<WorkerMessage>) => {
	const message = event.data;
	try {
		if (message.type === "init") {
			await ensureModel();
			self.postMessage({ type: "init-complete" } satisfies WorkerResponse);
		} else if (message.type === "detect") {
			await handleDetect({ blob: message.blob });
		}
	} catch (error) {
		self.postMessage({
			type: "error",
			error:
				error instanceof Error ? error.message : "Error al detectar caras",
		} satisfies WorkerResponse);
	}
};

async function ensureModel() {
	if (detector) return;

	lastReportedProgress = -1;
	fileBytes.clear();

	const createPipeline = pipeline as unknown as CreatePipeline;
	detector = await createPipeline("zero-shot-object-detection", MODEL_ID, {
		progress_callback: (info: {
			status?: string;
			file?: string;
			loaded?: number;
			total?: number;
		}) => reportInitProgress(info),
	});
}

function reportInitProgress(info: {
	status?: string;
	file?: string;
	loaded?: number;
	total?: number;
}) {
	const file = info.file;
	if (!file) return;

	if (info.status === "progress" && (info.total ?? 0) > 0) {
		fileBytes.set(file, { loaded: info.loaded ?? 0, total: info.total ?? 0 });
	} else if (info.status === "done") {
		const existing = fileBytes.get(file);
		if (existing) fileBytes.set(file, { loaded: existing.total, total: existing.total });
	}

	let totalLoaded = 0;
	let totalSize = 0;
	for (const { loaded, total } of fileBytes.values()) {
		totalLoaded += loaded;
		totalSize += total;
	}
	if (totalSize === 0) return;

	const progress = Math.floor((totalLoaded / totalSize) * 100);
	if (progress !== lastReportedProgress) {
		lastReportedProgress = progress;
		self.postMessage({
			type: "init-progress",
			progress,
		} satisfies WorkerResponse);
	}
}

async function handleDetect({ blob }: { blob: Blob }) {
	await ensureModel();
	if (!detector) throw new Error("Modelo no inicializado");

	const image = await RawImage.fromBlob(blob);

	const detections = await detector(image, LABELS, {
		threshold: THRESHOLD,
	});

	// OWL-ViT devuelve recuadros en píxeles; si vinieran normalizados (0..1),
	// los escalamos al tamaño de la imagen.
	const looksNormalized = detections.every(
		(d) =>
			d.box.xmax <= 1.5 &&
			d.box.ymax <= 1.5 &&
			d.box.xmin <= 1.5 &&
			d.box.ymin <= 1.5,
	);
	const scaleX = looksNormalized ? image.width : 1;
	const scaleY = looksNormalized ? image.height : 1;

	const boxes: FaceBox[] = detections.map((d) => ({
		x: d.box.xmin * scaleX,
		y: d.box.ymin * scaleY,
		w: (d.box.xmax - d.box.xmin) * scaleX,
		h: (d.box.ymax - d.box.ymin) * scaleY,
		score: d.score,
	}));

	self.postMessage({
		type: "done",
		boxes,
		width: image.width,
		height: image.height,
	} satisfies WorkerResponse);
}
