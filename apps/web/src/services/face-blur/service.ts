/**
 * Servicio de "desenfocar caras": corre el worker de detección sobre una
 * imagen y devuelve una copia con las caras difuminadas, lista para agregarla
 * a la biblioteca de medios con processMediaAssets.
 */
import type { MediaAsset } from "@/media/types";
import type { FaceBox, WorkerMessage, WorkerResponse } from "./worker";

export interface BlurFacesArgs {
	asset: MediaAsset;
	onProgress?: ({ progress }: { progress: number }) => void;
}

export interface BlurFacesResult {
	file: File | null;
	count: number;
}

export async function blurFacesInImage({
	asset,
	onProgress,
}: BlurFacesArgs): Promise<BlurFacesResult> {
	if (asset.type !== "image") {
		throw new Error("Solo se pueden detectar caras en imágenes");
	}

	const worker = new Worker(new URL("./worker.ts", import.meta.url), {
		type: "module",
	});

	try {
		const { boxes, width, height } = await new Promise<{
			boxes: FaceBox[];
			width: number;
			height: number;
		}>((resolve, reject) => {
			worker.addEventListener("message", (event: MessageEvent<WorkerResponse>) => {
				const response = event.data;
				switch (response.type) {
					case "init-progress":
						onProgress?.({ progress: response.progress });
						break;
					case "done":
						resolve({
							boxes: response.boxes,
							width: response.width,
							height: response.height,
						});
						break;
					case "error":
						reject(new Error(response.error));
						break;
				}
			});
			worker.addEventListener("error", (event: ErrorEvent) => {
				reject(new Error(event.message || "El worker falló"));
			});

			worker.postMessage({ type: "detect", blob: asset.file } satisfies WorkerMessage);
		});

		if (boxes.length === 0) {
			return { file: null, count: 0 };
		}

		const bitmap = await createImageBitmap(asset.file);
		const canvas = new OffscreenCanvas(width, height);
		const ctx = canvas.getContext("2d");
		if (!ctx) throw new Error("No se pudo crear el lienzo");

		ctx.drawImage(bitmap, 0, 0, width, height);

		const blurRadius = Math.max(8, Math.round(Math.min(width, height) * 0.04));
		const pad = 0.18;
		for (const box of boxes) {
			const x = Math.max(0, box.x - box.w * pad);
			const y = Math.max(0, box.y - box.h * pad);
			const w = Math.min(width - x, box.w * (1 + 2 * pad));
			const h = Math.min(height - y, box.h * (1 + 2 * pad));

			ctx.save();
			ctx.beginPath();
			ctx.rect(x, y, w, h);
			ctx.clip();
			ctx.filter = `blur(${blurRadius}px)`;
			ctx.drawImage(bitmap, 0, 0, width, height);
			ctx.restore();
		}
		bitmap.close();

		const blob = await canvas.convertToBlob({ type: "image/png" });
		const baseName = asset.name.replace(/\.[^.]+$/, "");
		const file = new File([blob], `${baseName} (caras difuminadas).png`, {
			type: "image/png",
		});

		return { file, count: boxes.length };
	} finally {
		worker.terminate();
	}
}
