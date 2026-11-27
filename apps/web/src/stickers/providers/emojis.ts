/**
 * Emojis dibujados con la fuente de emojis del equipo: no hay imágenes que descargar.
 * Su aspecto es el del sistema donde se edita y exporta (en Windows, Segoe UI Emoji).
 */
import { createStaticProvider, svgDataUrl, type StaticSticker } from "./static-provider";

export const EMOJI_SIZE = 512;

// emoji|nombre|palabras de búsqueda
const LIST = `
😀|Sonrisa|feliz cara
😂|Risa|llorar gracioso jaja
🤣|Carcajada|risa jaja
😊|Contento|feliz timido
😍|Enamorado|amor ojos corazon
🥰|Cariño|amor corazones
😘|Beso|amor
😎|Canchero|lentes cool
🤩|Asombrado|estrellas wow
🥳|Fiesta|cumpleaños celebrar
😉|Guiño|
😜|Lengua|broma
🤔|Pensando|duda
🤨|Sospecha|ceja duda
😮|Sorpresa|wow oh
😱|Grito|susto miedo
🤯|Explotado|mente wow
😢|Triste|llorar
😭|Llanto|llorar triste
😡|Enojado|bronca
🤬|Furioso|insulto
😴|Dormido|sueño zzz
🤤|Antojo|hambre rico
🤫|Silencio|secreto
🙄|Ojos arriba|fastidio
😬|Incómodo|nervios
🤝|Acuerdo|manos trato
👍|Pulgar arriba|like bien ok
👎|Pulgar abajo|mal dislike
👏|Aplauso|bravo
🙌|Festejo|manos arriba
🙏|Gracias|por favor rezar
💪|Fuerza|musculo gym
👌|Perfecto|ok
✌️|Victoria|paz dos
🤘|Rock|cuernos
👇|Señalar abajo|dedo mira
👆|Señalar arriba|dedo mira
👉|Señalar derecha|dedo mira
👈|Señalar izquierda|dedo mira
👀|Ojos|mirar atencion
🧠|Cerebro|idea mente
❤️|Corazón rojo|amor like
🧡|Corazón naranja|amor
💛|Corazón amarillo|amor
💚|Corazón verde|amor
💙|Corazón azul|amor
💜|Corazón violeta|amor
🖤|Corazón negro|amor
🤍|Corazón blanco|amor
💔|Corazón roto|desamor
💯|Cien|puntaje total
🔥|Fuego|hot tendencia
✨|Brillos|magia nuevo
⭐|Estrella|favorito
🌟|Estrella brillante|destacado
💥|Explosión|golpe boom
⚡|Rayo|rapido energia
🎉|Papel picado|fiesta celebrar
🎊|Confeti|fiesta
🎁|Regalo|premio sorteo
🏆|Trofeo|ganador premio
🥇|Medalla de oro|primero
🎯|Objetivo|diana meta
🚀|Cohete|lanzamiento crecer
💡|Idea|foco tip
📌|Chinche|fijar importante
📍|Ubicación|lugar mapa
📢|Altavoz|anuncio
📣|Megáfono|anuncio oferta
🔔|Campana|notificacion suscribite
🔕|Sin notificación|silencio
💬|Globo de chat|comentar mensaje
📱|Celular|telefono
💻|Notebook|computadora
📷|Cámara|foto
🎥|Filmadora|video
🎬|Claqueta|cine accion
🎵|Nota musical|musica
🎶|Notas musicales|musica
🎤|Micrófono|cantar voz
🎧|Auriculares|musica
💰|Bolsa de plata|dinero precio
💵|Billete|dinero efectivo
💳|Tarjeta|pago credito
🛒|Carrito|compra tienda
🛍️|Bolsas|compras oferta
🏷️|Etiqueta|precio descuento
📦|Paquete|envio caja
🚚|Camión|envio entrega
⏰|Despertador|hora apurate
⏳|Reloj de arena|tiempo espera
📅|Calendario|fecha dia
✅|Tilde verde|check listo si
✔️|Tilde|check
❌|Cruz roja|no error
⚠️|Advertencia|cuidado atencion
🚫|Prohibido|no
❓|Pregunta|duda
❗|Exclamación|atencion
➡️|Flecha derecha|siguiente
⬅️|Flecha izquierda|anterior
⬆️|Flecha arriba|subir
⬇️|Flecha abajo|bajar
🔴|Círculo rojo|vivo grabando
🟢|Círculo verde|disponible
☀️|Sol|verano calor
🌙|Luna|noche
🌈|Arcoíris|colores
❄️|Nieve|frio invierno
🌹|Rosa|flor
🌸|Flor|primavera
🍀|Trébol|suerte
🐶|Perro|mascota
🐱|Gato|mascota
🍕|Pizza|comida
🍔|Hamburguesa|comida
🍦|Helado|postre
☕|Café|desayuno
🍺|Cerveza|bebida
🥂|Brindis|celebrar
⚽|Pelota|futbol deporte
🏀|Básquet|deporte
🚗|Auto|vehiculo
✈️|Avión|viaje
🏠|Casa|hogar
`;

export const EMOJIS: readonly StaticSticker[] = LIST.trim()
	.split("\n")
	.map((line) => {
		const [value, name, keywords = ""] = line.split("|");
		return { value, name, keywords };
	});

export function emojiUrl(value: string): string {
	return svgDataUrl({
		width: EMOJI_SIZE,
		height: EMOJI_SIZE,
		body: `<text x="50%" y="50%" text-anchor="middle" dominant-baseline="central" font-size="400" font-family="'Segoe UI Emoji','Apple Color Emoji','Noto Color Emoji',sans-serif">${value.replace(/[<>&]/g, "")}</text>`,
	});
}

export const emojisProvider = createStaticProvider({
	id: "emojis",
	stickers: EMOJIS,
	url: emojiUrl,
});
