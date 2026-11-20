/**
 * Worker de "quitar fondo" para imágenes.
 * Usa el modelo de segmentación RMBG-1.4 (transformers.js) para calcular un
 * alpha por píxel y devolver la imagen recortada en RGBA. Mismo patrón que el
 * worker de transcripción (services/transcription/worker.ts).
 */
import {
	AutoModel,
	AutoProcessor,
	RawImage,
	type PreTrainedModel,
	type Processor,
} from "@huggingface/transformers";

const MODEL_ID = "briaai/RMBG-1.4";

export type WorkerMessage =
	| { type: "init" }
	| { type: "process"; blob: Blob };

export type WorkerResponse =
	| { type: "init-progress"; progress: number }
	| { type: "init-complete" }
	| { type: "error"; error: string }
	| { type: "done"; data: ArrayBuffer; width: number; height: number };

let model: PreTrainedModel | null = null;
let processor: Processor | null = null;
let lastReportedProgress = -1;
const fileBytes = new Map<string, { loaded: number; total: number }>();

self.onmessage = async (event: MessageEvent<WorkerMessage>) => {
	const message = event.data;
	try {
		if (message.type === "init") {
			await ensureModel();
			self.postMessage({ type: "init-complete" } satisfies WorkerResponse);
		} else if (message.type === "process") {
			await handleProcess({ blob: message.blob });
		}
	} catch (error) {
		self.postMessage({
			type: "error",
			error: error instanceof Error ? error.message : "Error al quitar el fondo",
		} satisfies WorkerResponse);
	}
};

async function ensureModel() {
	if (model && processor) return;

	lastReportedProgress = -1;
	fileBytes.clear();

	model = await AutoModel.from_pretrained(MODEL_ID, {
		// RMBG-1.4 es un modelo "custom": sin cuantizar para no perder calidad del alpha.
		config: { model_type: "custom" } as unknown as undefined,
		progress_callback: (info: {
			status?: string;
			file?: string;
			loaded?: number;
			total?: number;
		}) => reportInitProgress(info),
	});
	processor = await AutoProcessor.from_pretrained(MODEL_ID);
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

async function handleProcess({ blob }: { blob: Blob }) {
	await ensureModel();
	if (!model || !processor) throw new Error("Modelo no inicializado");

	const image = await RawImage.fromBlob(blob);

	// El procesador normaliza/redimensiona a lo que espera el modelo.
	const processed = (await processor(image)) as { pixel_values: unknown };
	const result = (await model({ input: processed.pixel_values })) as {
		output: Array<{
			mul(value: number): { to(dtype: string): unknown };
		}>;
	};

	// La salida es una máscara 0..1; la pasamos a 0..255 y la volvemos al tamaño original.
	const maskTensor = result.output[0].mul(255).to("uint8");
	const mask = (await RawImage.fromTensor(
		maskTensor as never,
	).resize(image.width, image.height)) as unknown as { data: Uint8Array | Uint8ClampedArray };

	// Imagen original en RGBA y el alpha reemplazado por la máscara.
	const rgba = image.clone().rgba() as unknown as {
		data: Uint8ClampedArray;
		width: number;
		height: number;
	};
	const out = new Uint8ClampedArray(rgba.data.length);
	out.set(rgba.data);

	const alpha = mask.data;
	const pixels = image.width * image.height;
	for (let i = 0; i < pixels; i++) {
		out[i * 4 + 3] = alpha[i] ?? 0;
	}

	self.postMessage({
		type: "done",
		data: out.buffer as ArrayBuffer,
		width: image.width,
		height: image.height,
	} satisfies WorkerResponse);
}
