/**
 * Servicio de "quitar fondo": corre el worker RMBG sobre una imagen y devuelve
 * el recorte como un archivo PNG con transparencia, listo para agregarlo a la
 * biblioteca de medios con processMediaAssets.
 */
import type { MediaAsset } from "@/media/types";
import type { WorkerMessage, WorkerResponse } from "./worker";

export interface RemoveBackgroundArgs {
	asset: MediaAsset;
	onProgress?: ({ progress }: { progress: number }) => void;
}

export async function removeImageBackground({
	asset,
	onProgress,
}: RemoveBackgroundArgs): Promise<File> {
	if (asset.type !== "image") {
		throw new Error("Solo se puede quitar el fondo de imágenes");
	}

	const worker = new Worker(new URL("./worker.ts", import.meta.url), {
		type: "module",
	});

	try {
		const { data, width, height } = await new Promise<{
			data: ArrayBuffer;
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
							data: response.data,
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

			worker.postMessage({ type: "process", blob: asset.file } satisfies WorkerMessage);
		});

		const canvas = new OffscreenCanvas(width, height);
		const ctx = canvas.getContext("2d");
		if (!ctx) throw new Error("No se pudo crear el lienzo");
		ctx.putImageData(
			new ImageData(new Uint8ClampedArray(data), width, height),
			0,
			0,
		);
		const blob = await canvas.convertToBlob({ type: "image/png" });

		const baseName = asset.name.replace(/\.[^.]+$/, "");
		return new File([blob], `${baseName} (sin fondo).png`, {
			type: "image/png",
		});
	} finally {
		worker.terminate();
	}
}
