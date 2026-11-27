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
- {"type":"catalog"}: transiciones, efectos, plantillas de texto y parámetros editables
  (nombres, rangos y opciones). Consultalo antes de usar efectos o parámetros.
- {"type":"add_text","sceneId","text","startSeconds","durationSeconds" (opcional, 5),
  "template" (opcional), "params" (opcional)}
- {"type":"add_media","sceneId","assetId","startSeconds"}
- {"type":"set_text","sceneId","trackId","elementId","text"}
- {"type":"move","sceneId","trackId","elementId","startSeconds","targetTrackId" (opcional)}
- {"type":"split","sceneId","trackId","elementId","atSeconds" (tiempo en la línea de tiempo),
  "keep": "both" | "left" | "right"}
- {"type":"delete","sceneId","trackId","elementId"}
- {"type":"trim","sceneId","trackId","elementId","fromSeconds","toSeconds"}: conserva solo ese
  tramo (tiempos de la línea de tiempo; podés omitir uno). Devuelve el identificador nuevo.
- {"type":"close_gaps","sceneId","trackId"}: junta los clips de la pista desde el segundo 0.
  No mueve textos ni efectos de otras pistas.
- {"type":"set_params","sceneId","trackId","elementId","params":{...}}: estilo de texto, posición,
  escala, opacidad, volumen o valores de un efecto. Ejemplo: {"fontSize":8,"color":"#ff0000"}
- {"type":"add_effect","sceneId","effectType","startSeconds","durationSeconds",
  "params" (opcional)}: color, desenfoque y estilos sobre todo lo que esté debajo en ese tramo.
- {"type":"add_transition","sceneId","elementId","where": "start" | "end","transitionId",
  "durationSeconds" (opcional, 0.5)}: solo clips de video o imagen de la pista principal.
- {"type":"remove_transition","sceneId","elementId","where"}
- {"type":"batch","commands":[...]}: hasta 50 órdenes de modificación juntas, todo o nada.
  Usá identificadores ya conocidos: no podés referirte a algo creado en el mismo batch.

Stickers y movimiento (los identificadores salen de catalog):
- {"type":"add_sticker","sceneId","stickerId","startSeconds","durationSeconds" (opcional),
  "params" (opcional)}: emojis, carteles, figuras y banderas. Posición y tamaño con
  "transform.positionX", "transform.positionY", "transform.scaleX" y "transform.scaleY"
  (en píxeles; 0,0 es el centro del lienzo).
- {"type":"add_animation","sceneId","trackId","elementId","animationId",
  "side": "in" | "out" | "both", "durationSeconds" (opcional, 0.4)}: entrada o salida para
  textos, stickers, imágenes o videos.
- {"type":"remove_animation","sceneId","trackId","elementId"}
- {"type":"set_keyframes","sceneId","trackId","elementId","property",
  "keyframes":[{"atSeconds","value"}]}: movimiento a medida. "atSeconds" cuenta desde el inicio
  del elemento. Propiedades: transform.positionX/Y, transform.scaleX/Y, transform.rotate,
  opacity y volume (dB). Para un acercamiento lento: keyframes en scaleX y en scaleY.
- {"type":"set_speed","sceneId","trackId","elementId","rate"}: 0.1 a 5 (0.5 es cámara lenta),
  solo video y audio. El resto acompaña: textos, subtítulos, stickers y efectos que estaban
  sobre el clip se ajustan en proporción, y lo posterior de todas las pistas se corre. El audio
  de otras pistas que coincide con el clip no cambia de velocidad.

Para escuchar y mirar el video (van solas, no dentro de batch):
- {"type":"transcribe","sceneId","language" (opcional, ej. "es"),"model" (opcional,
  "small" por defecto, "tiny" es más rápido y menos preciso)}: devuelve "segments" con texto y
  tiempos de la línea de tiempo, y "silences" (pausas largas). Puede tardar varios minutos,
  sobre todo la primera vez: seguí consultando el estado.
- {"type":"frames","sceneId","times":[segundos, hasta 6]}: capturas del video tal como se ve.
  Cada una viene en "jpegBase64": decodificala a un archivo .jpg y abrilo para verlo.

Para editar según el contenido:
- {"type":"cut_ranges","sceneId","ranges":[{"fromSeconds","toSeconds"}]}: quita esos tramos en
  todas las pistas y junta el resto. Pasá todos los tramos en una sola orden, con los tiempos
  actuales. Después los tiempos cambian: volvé a inspeccionar o transcribir.
- {"type":"add_captions","sceneId","captions":[{"text","startSeconds","durationSeconds"}]}:
  subtítulos en una pista nueva. Corregí errores de la transcripción y usá frases cortas.
  Hacé primero los cortes y después los subtítulos.

Reglas:
- Si el estado es "unknown" o "expired", inspeccioná de nuevo antes de repetir.
- No podés importar archivos ni exportar. La transcripción puede tener errores y solo ves las
  capturas que pedís: no inventes lo que contiene el video.
- Preguntame antes de borrar o de recortar material; para cortes, mostrame antes la lista.
`;
}
