import type { MediaAsset } from "@/media/types";
import type { TProject } from "@/project/types";
import { generateUUID } from "@/utils/id";
import { storageService } from "./service";

/**
 * Respaldo de un proyecto en un solo archivo (.opencutproject).
 *
 * Formato (sin compresión, sin dependencias):
 *   8 bytes   "OPENCUT1"
 *   4 bytes   largo de la cabecera (uint32, little endian)
 *   N bytes   cabecera JSON (proyecto + metadatos de medios + posición de cada archivo)
 *   resto     los archivos de medios, uno detrás de otro
 *
 * Los medios se concatenan como Blob, así que los videos no se cargan enteros en memoria.
 */

const MAGIC = "OPENCUT1";
export const BACKUP_EXTENSION = ".opencutproject";

interface BackupMediaEntry {
	meta: Omit<MediaAsset, "file" | "url">;
	fileName: string;
	mimeType: string;
	lastModified: number;
	size: number;
	offset: number;
}

interface BackupHeader {
	format: 1;
	savedAt: string;
	project: unknown;
	media: BackupMediaEntry[];
}

export interface ProjectBackupResult {
	blob: Blob;
	fileName: string;
	mediaCount: number;
}

export async function exportProjectBackup({
	projectId,
}: {
	projectId: string;
}): Promise<ProjectBackupResult> {
	const loaded = await storageService.loadProject({ id: projectId });
	if (!loaded) throw new Error("No se encontró el proyecto");
	const assets = await storageService.loadAllMediaAssets({ projectId });

	const media: BackupMediaEntry[] = [];
	const files: Blob[] = [];
	let offset = 0;
	for (const asset of assets) {
		const { file, url: _url, ...meta } = asset;
		media.push({
			meta,
			fileName: file.name || asset.name,
			mimeType: file.type,
			lastModified: file.lastModified,
			size: file.size,
			offset,
		});
		files.push(file);
		offset += file.size;
	}

	const header: BackupHeader = {
		format: 1,
		savedAt: new Date().toISOString(),
		project: loaded.project,
		media,
	};
	const headerBytes = new TextEncoder().encode(JSON.stringify(header));
	const lengthBytes = new Uint8Array(4);
	new DataView(lengthBytes.buffer).setUint32(0, headerBytes.byteLength, true);

	const blob = new Blob([MAGIC, lengthBytes, headerBytes, ...files], {
		type: "application/octet-stream",
	});
	const safeName = loaded.project.metadata.name.replace(/[\\/:*?"<>|]+/g, "_");
	return { blob, fileName: `${safeName}${BACKUP_EXTENSION}`, mediaCount: assets.length };
}

function reviveProject(raw: unknown): TProject {
	const project = raw as TProject;
	return {
		...project,
		metadata: {
			...project.metadata,
			createdAt: new Date(project.metadata.createdAt),
			updatedAt: new Date(project.metadata.updatedAt),
		},
		scenes: project.scenes.map((scene) => ({
			...scene,
			createdAt: new Date(scene.createdAt),
			updatedAt: new Date(scene.updatedAt),
		})),
	};
}

export async function importProjectBackup({
	file,
}: {
	file: File;
}): Promise<{ projectId: string; name: string; renamed: boolean }> {
	const prefixLength = MAGIC.length + 4;
	const prefix = new Uint8Array(await file.slice(0, prefixLength).arrayBuffer());
	if (new TextDecoder().decode(prefix.slice(0, MAGIC.length)) !== MAGIC) {
		throw new Error("El archivo no es un respaldo de OpenCut válido");
	}
	const headerLength = new DataView(prefix.buffer).getUint32(MAGIC.length, true);
	const headerEnd = prefixLength + headerLength;
	if (headerEnd > file.size) throw new Error("El respaldo está incompleto o dañado");

	const header = JSON.parse(
		await file.slice(prefixLength, headerEnd).text(),
	) as BackupHeader;
	if (header.format !== 1) throw new Error("Versión de respaldo no compatible");

	const project = reviveProject(header.project);
	// Si ya existe un proyecto con ese id, se importa como copia para no pisarlo.
	const existing = await storageService.loadProject({ id: project.metadata.id });
	const renamed = existing !== null;
	if (renamed) {
		project.metadata = {
			...project.metadata,
			id: generateUUID(),
			name: `${project.metadata.name} (copia)`,
		};
	}

	for (const entry of header.media) {
		const start = headerEnd + entry.offset;
		const end = start + entry.size;
		if (end > file.size) throw new Error(`Falta el medio «${entry.fileName}» en el respaldo`);
		const mediaFile = new File([file.slice(start, end, entry.mimeType)], entry.fileName, {
			type: entry.mimeType,
			lastModified: entry.lastModified,
		});
		await storageService.saveMediaAsset({
			projectId: project.metadata.id,
			mediaAsset: { ...entry.meta, file: mediaFile } as MediaAsset,
		});
	}

	await storageService.saveProject({ project });
	return { projectId: project.metadata.id, name: project.metadata.name, renamed };
}
