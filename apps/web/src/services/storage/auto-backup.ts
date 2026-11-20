import type { EditorCore } from "@/core";
import { BACKUP_EXTENSION, exportProjectBackup } from "./project-backup";

/**
 * Respaldo automático a una carpeta del disco, elegida una sola vez por el usuario.
 * Usa la API de acceso a carpetas del navegador (Chrome y Edge). El permiso de acceso
 * se pierde al cerrar el navegador: hay que volver a concederlo con un clic.
 */

type Permission = "granted" | "prompt" | "denied";

interface PermissionHandle {
	queryPermission(options: { mode: "readwrite" }): Promise<Permission>;
	requestPermission(options: { mode: "readwrite" }): Promise<Permission>;
}

const DB_NAME = "opencut-auto-backup";
const STORE = "handles";
const FOLDER_KEY = "folder";

export const AUTO_BACKUP_INTERVAL_MS = 5 * 60 * 1000;
export const AUTO_BACKUP_EVENT = "opencut-auto-backup";

function openDatabase(): Promise<IDBDatabase> {
	return new Promise((resolve, reject) => {
		const request = indexedDB.open(DB_NAME, 1);
		request.onupgradeneeded = () => {
			request.result.createObjectStore(STORE);
		};
		request.onsuccess = () => resolve(request.result);
		request.onerror = () => reject(request.error);
	});
}

async function idbGet<T>(key: string): Promise<T | null> {
	const db = await openDatabase();
	return new Promise((resolve, reject) => {
		const request = db.transaction(STORE).objectStore(STORE).get(key);
		request.onsuccess = () => resolve((request.result as T) ?? null);
		request.onerror = () => reject(request.error);
	});
}

async function idbSet(key: string, value: unknown): Promise<void> {
	const db = await openDatabase();
	return new Promise((resolve, reject) => {
		const tx = db.transaction(STORE, "readwrite");
		if (value === null) tx.objectStore(STORE).delete(key);
		else tx.objectStore(STORE).put(value, key);
		tx.oncomplete = () => resolve();
		tx.onerror = () => reject(tx.error);
	});
}

export function isFolderPickerSupported(): boolean {
	return typeof window !== "undefined" && "showDirectoryPicker" in window;
}

export function loadBackupFolder(): Promise<FileSystemDirectoryHandle | null> {
	return idbGet<FileSystemDirectoryHandle>(FOLDER_KEY);
}

export async function setBackupFolder(handle: FileSystemDirectoryHandle | null): Promise<void> {
	await idbSet(FOLDER_KEY, handle);
}

/** Abre el selector de carpetas del sistema (requiere un clic del usuario). */
export async function pickBackupFolder(): Promise<FileSystemDirectoryHandle> {
	const picker = (
		window as unknown as {
			showDirectoryPicker: (options: {
				id: string;
				mode: "readwrite";
			}) => Promise<FileSystemDirectoryHandle>;
		}
	).showDirectoryPicker;
	const handle = await picker({ id: "opencut-backups", mode: "readwrite" });
	await setBackupFolder(handle);
	return handle;
}

export function queryFolderPermission(handle: FileSystemDirectoryHandle): Promise<Permission> {
	return (handle as unknown as PermissionHandle).queryPermission({ mode: "readwrite" });
}

/** Pide de nuevo el permiso (requiere un clic del usuario). */
export async function requestFolderPermission(handle: FileSystemDirectoryHandle): Promise<boolean> {
	const result = await (handle as unknown as PermissionHandle).requestPermission({
		mode: "readwrite",
	});
	return result === "granted";
}

async function writeFile(folder: FileSystemDirectoryHandle, name: string, data: Blob) {
	const file = await folder.getFileHandle(name, { create: true });
	const writable = await file.createWritable();
	try {
		await writable.write(data);
	} finally {
		await writable.close();
	}
}

async function fileExists(folder: FileSystemDirectoryHandle, name: string): Promise<boolean> {
	try {
		await folder.getFileHandle(name);
		return true;
	} catch {
		return false;
	}
}

export interface AutoBackupResult {
	status: "saved" | "skipped";
	reason?: "no-folder" | "no-permission" | "no-project" | "unchanged";
	fileName?: string;
	bytes?: number;
	dailyCopy?: boolean;
}

let lastBackedUpStamp = 0;

/**
 * Guarda un respaldo del proyecto activo en la carpeta elegida: el más reciente en
 * `Nombre.opencutproject` y, una vez al día, una copia con fecha. Solo escribe si el proyecto
 * cambió desde el último respaldo (salvo `force`).
 */
export async function runAutoBackup({
	editor,
	force = false,
	folder: givenFolder,
}: {
	editor: EditorCore;
	force?: boolean;
	folder?: FileSystemDirectoryHandle;
}): Promise<AutoBackupResult> {
	const folder = givenFolder ?? (await loadBackupFolder());
	if (!folder) return { status: "skipped", reason: "no-folder" };
	if ((await queryFolderPermission(folder).catch(() => "denied")) !== "granted") {
		return { status: "skipped", reason: "no-permission" };
	}

	const project = editor.project.getActiveOrNull();
	if (!project) return { status: "skipped", reason: "no-project" };

	const stamp = project.metadata.updatedAt.getTime();
	if (!force && stamp === lastBackedUpStamp) return { status: "skipped", reason: "unchanged" };

	const { blob, fileName } = await exportProjectBackup({ projectId: project.metadata.id });
	await writeFile(folder, fileName, blob);

	const today = new Date().toISOString().slice(0, 10);
	const baseName = fileName.slice(0, -BACKUP_EXTENSION.length);
	const dailyName = `${baseName} ${today}${BACKUP_EXTENSION}`;
	let dailyCopy = false;
	if (!(await fileExists(folder, dailyName))) {
		await writeFile(folder, dailyName, blob);
		dailyCopy = true;
	}

	lastBackedUpStamp = stamp;
	window.dispatchEvent(new CustomEvent(AUTO_BACKUP_EVENT, { detail: { at: Date.now(), fileName } }));
	return { status: "saved", fileName, bytes: blob.size, dailyCopy };
}
