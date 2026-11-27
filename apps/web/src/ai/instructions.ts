/** Texto que el usuario le pega a su IA para que edite por la API. */
export function aiInstructions({
	origin,
	token,
}: {
	origin: string;
	token: string;
}): string {
	return `Vas a editar mi proyecto de video en OpenCut mediante su API HTTP.

URL: ${origin}/api/editing
Cabecera en todos los pedidos: Authorization: Bearer ${token}
El token es secreto: no lo muestres ni lo guardes en archivos que se compartan.

Yo tengo el proyecto abierto en mi navegador. Los cambios se aplican ahí.

1. GET ${origin}/api/editing
   Devuelve {"sessions":[{"sessionId","projectId"}]}. Si está vacío, pedime que abra el proyecto.
2. POST ${origin}/api/editing con Content-Type: application/json
   {"action":"submit","sessionId":"<sessionId>","commandId":"<UUID nuevo>","command":{...}}
3. GET ${origin}/api/editing?commandId=<UUID> cada medio segundo mientras "status" sea
   "queued" o "running". Termina en "succeeded" (con "result"), "failed", "expired" o "unknown".
   Un solo comando a la vez.

Comandos (tiempos en segundos):
- {"type":"inspect"}: escena, pistas, clips y archivos importados con sus identificadores.
  Empezá siempre por acá.
- {"type":"add_text","sceneId","text","startSeconds","durationSeconds" (opcional, 5)}
- {"type":"add_media","sceneId","assetId","startSeconds"}
- {"type":"set_text","sceneId","trackId","elementId","text"}
- {"type":"move","sceneId","trackId","elementId","startSeconds","targetTrackId" (opcional)}
- {"type":"split","sceneId","trackId","elementId","atSeconds" (tiempo en la línea de tiempo),
  "keep": "both" | "left" | "right"}
- {"type":"delete","sceneId","trackId","elementId"}

Reglas:
- Si el estado es "unknown" o "expired", inspeccioná de nuevo antes de repetir.
- No podés ver ni escuchar el video, importar archivos ni exportar. No inventes lo que contiene.
- Preguntame antes de borrar o de recortar material.
`;
}
