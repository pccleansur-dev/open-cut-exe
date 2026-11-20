import { randomBytes, timingSafeEqual } from "node:crypto";
import { createWriteStream, existsSync, mkdirSync, readdirSync, rmSync, statSync } from "node:fs";
import http from "node:http";
import os from "node:os";
import { basename, extname, join } from "node:path";
import qrcode from "@/lib/vendor/qrcode-generator/qrcode";

/**
 * Receptor para enviar fotos, videos y audios del celular al PC por la red local.
 *
 * - Solo existe mientras el usuario lo tiene encendido (botón "Celular") y se apaga solo a los 15 min.
 * - Escucha en la red local (0.0.0.0) en un puerto aparte; la app principal sigue solo en 127.0.0.1.
 * - Cada encendido genera un enlace con una clave aleatoria: sin ella no se acepta nada.
 * - Solo recibe formatos de medios conocidos y los guarda en la carpeta "inbox" de la instalación.
 */

export const RECEIVER_PORT = 39218;
const AUTO_STOP_MS = 15 * 60 * 1000;
const MAX_BYTES = 4 * 1024 ** 3;
const ALLOWED_EXTENSIONS = new Set([
	".mp4", ".mov", ".m4v", ".webm", ".mkv", ".avi", ".3gp",
	".jpg", ".jpeg", ".png", ".webp", ".gif",
	".mp3", ".m4a", ".wav", ".aac", ".ogg", ".flac",
]);

interface Receiver {
	server: http.Server;
	token: string;
	dir: string;
	timer: NodeJS.Timeout;
	urls: string[];
	expiresAt: number;
}

const holder = globalThis as typeof globalThis & { __opencutPhone?: Receiver };

export function inboxDirectory(home: string): string {
	return join(home, "inbox");
}

/** Direcciones IPv4 de este equipo en la red local (las de redes privadas primero). */
export function lanAddresses(): string[] {
	const found: string[] = [];
	for (const entries of Object.values(os.networkInterfaces())) {
		for (const entry of entries ?? []) {
			if (entry.family === "IPv4" && !entry.internal) found.push(entry.address);
		}
	}
	const isPrivate = (ip: string) =>
		ip.startsWith("192.168.") || ip.startsWith("10.") || /^172\.(1[6-9]|2\d|3[01])\./.test(ip);
	return found.sort((a, b) => Number(isPrivate(b)) - Number(isPrivate(a)));
}

function safeFileName(raw: string | null): string {
	const base = basename(raw ?? "").replace(/[<>:"/\\|?*\u0000-\u001f]/g, "_").trim();
	return (base || "archivo").slice(-120);
}

function uniquePath(dir: string, name: string): string {
	const extension = extname(name);
	const stem = name.slice(0, name.length - extension.length);
	let candidate = join(dir, name);
	for (let i = 2; existsSync(candidate); i++) candidate = join(dir, `${stem} (${i})${extension}`);
	return candidate;
}

function tokenMatches(given: string, expected: string): boolean {
	const a = Buffer.from(given);
	const b = Buffer.from(expected);
	return a.length === b.length && timingSafeEqual(a, b);
}

function uploadPage(): string {
	return `<!doctype html><html lang="es"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>Enviar a OpenCut</title>
<style>
body{margin:0;font-family:system-ui,sans-serif;background:#0b0b0b;color:#f5f5f5}
main{max-width:30rem;margin:0 auto;padding:1.5rem}
h1{font-size:1.4rem;margin:0 0 .5rem}p{color:#a1a1aa;line-height:1.5}
label{display:block;text-align:center;background:#2563eb;color:#fff;padding:1rem;border-radius:.75rem;font-weight:600;margin:1.25rem 0}
ul{list-style:none;padding:0}li{padding:.6rem .8rem;margin:.4rem 0;background:#18181b;border-radius:.5rem;word-break:break-all;font-size:.9rem}
</style></head><body><main>
<h1>Enviar al PC</h1>
<p>Elige las fotos, videos o audios que quieres pasar a OpenCut. Aparecerán en tu proyecto del PC.</p>
<label>Elegir archivos<input id="f" type="file" multiple accept="video/*,image/*,audio/*" hidden></label>
<ul id="list"></ul>
<script>
var token=new URLSearchParams(location.search).get("t")||"";
var list=document.getElementById("list");
document.getElementById("f").addEventListener("change",async function(e){
  for(const file of e.target.files){
    const li=document.createElement("li");li.textContent=file.name+" — enviando…";list.appendChild(li);
    try{
      const r=await fetch("/upload?t="+encodeURIComponent(token)+"&name="+encodeURIComponent(file.name),{method:"POST",body:file});
      li.textContent=file.name+(r.ok?" — enviado ✓":" — error "+r.status);
    }catch(err){li.textContent=file.name+" — error de red";}
  }
  e.target.value="";
});
</script></main></body></html>`;
}

function createHandler(token: string, dir: string): http.RequestListener {
	return (request, response) => {
		const url = new URL(request.url ?? "/", "http://receiver");
		if (!tokenMatches(url.searchParams.get("t") ?? "", token)) {
			response.statusCode = 403;
			response.end("Enlace no válido o caducado");
			return;
		}

		if (request.method === "GET" && url.pathname === "/") {
			response.setHeader("Content-Type", "text/html; charset=utf-8");
			response.end(uploadPage());
			return;
		}

		if (request.method === "POST" && url.pathname === "/upload") {
			const name = safeFileName(url.searchParams.get("name"));
			if (!ALLOWED_EXTENSIONS.has(extname(name).toLowerCase())) {
				response.statusCode = 415;
				response.end("Formato no admitido");
				return;
			}
			if (Number(request.headers["content-length"] ?? 0) > MAX_BYTES) {
				response.statusCode = 413;
				response.end("Archivo demasiado grande");
				return;
			}
			mkdirSync(dir, { recursive: true });
			const target = uniquePath(dir, name);
			const out = createWriteStream(target);
			request.pipe(out);
			out.on("finish", () => {
				response.setHeader("Content-Type", "application/json");
				response.end('{"ok":true}');
			});
			out.on("error", () => {
				response.statusCode = 500;
				response.end();
			});
			request.on("aborted", () => {
				out.destroy();
				rmSync(target, { force: true });
			});
			return;
		}

		response.statusCode = 404;
		response.end();
	};
}

export function listInbox(home: string): Array<{ name: string; size: number; modified: number }> {
	const dir = inboxDirectory(home);
	if (!existsSync(dir)) return [];
	return readdirSync(dir)
		.map((name) => {
			const stats = statSync(join(dir, name));
			return { name, size: stats.size, modified: stats.mtimeMs };
		})
		.sort((a, b) => b.modified - a.modified);
}

export function phoneStatus(home: string) {
	const receiver = holder.__opencutPhone;
	const base = { files: listInbox(home) };
	if (!receiver) return { running: false, ...base };
	const url = receiver.urls[0];
	return {
		running: true,
		...base,
		urls: receiver.urls,
		url,
		qrSvg: url ? makeSvg(url) : null,
		expiresAt: receiver.expiresAt,
	};
}

function makeSvg(text: string): string {
	const qr = qrcode(0, "M");
	qr.addData(text);
	qr.make();
	return qr.createSvgTag({ cellSize: 6, margin: 2, scalable: true });
}

export function stopPhoneReceiver(): void {
	const receiver = holder.__opencutPhone;
	if (!receiver) return;
	clearTimeout(receiver.timer);
	receiver.server.close();
	receiver.server.closeAllConnections?.();
	holder.__opencutPhone = undefined;
}

export async function startPhoneReceiver(home: string): Promise<void> {
	if (holder.__opencutPhone) return;
	const addresses = lanAddresses();
	if (addresses.length === 0) throw new Error("No encontré una red local. Conéctate a un Wi‑Fi.");

	const token = randomBytes(16).toString("hex");
	const dir = inboxDirectory(home);
	const server = http.createServer(createHandler(token, dir));
	await new Promise<void>((resolve, reject) => {
		server.once("error", reject);
		server.listen(RECEIVER_PORT, "0.0.0.0", () => resolve());
	});

	holder.__opencutPhone = {
		server,
		token,
		dir,
		urls: addresses.map((ip) => `http://${ip}:${RECEIVER_PORT}/?t=${token}`),
		expiresAt: Date.now() + AUTO_STOP_MS,
		timer: setTimeout(stopPhoneReceiver, AUTO_STOP_MS),
	};
}
