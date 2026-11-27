/** Stickers propios (carteles, flechas, marcas) dibujados en SVG. */
import { createStaticProvider, svgDataUrl, type StaticSticker } from "./static-provider";

type Design = { width: number; height: number; body: string };

const FONT = "Impact,'Arial Black',sans-serif";

function text({
	value,
	x,
	y,
	size,
	color,
}: {
	value: string;
	x: number;
	y: number;
	size: number;
	color: string;
}) {
	return `<text x="${x}" y="${y}" text-anchor="middle" dominant-baseline="central" font-family="${FONT}" font-size="${size}" fill="${color}">${value}</text>`;
}

function pill(value: string, background: string, color = "#ffffff"): Design {
	const width = Math.max(420, value.length * 82 + 140);
	return {
		width,
		height: 200,
		body: `<rect x="10" y="10" width="${width - 20}" height="180" rx="90" fill="${background}" stroke="#ffffff" stroke-width="12"/>${text({ value, x: width / 2, y: 104, size: 112, color })}`,
	};
}

function burst(value: string, background: string, color = "#ffffff"): Design {
	const points = Array.from({ length: 32 }, (_, index) => {
		const angle = (index * Math.PI) / 16;
		const radius = index % 2 === 0 ? 250 : 205;
		return `${(256 + radius * Math.cos(angle)).toFixed(1)},${(256 + radius * Math.sin(angle)).toFixed(1)}`;
	}).join(" ");
	const size = Math.min(150, Math.floor(620 / value.length));
	return {
		width: 512,
		height: 512,
		body: `<polygon points="${points}" fill="${background}"/>${text({ value, x: 256, y: 262, size, color })}`,
	};
}

function stroke(path: string, color: string, width = 512, height = 512): Design {
	return {
		width,
		height,
		body: `<path d="${path}" fill="none" stroke="#ffffff" stroke-width="76" stroke-linecap="round" stroke-linejoin="round"/><path d="${path}" fill="none" stroke="${color}" stroke-width="44" stroke-linecap="round" stroke-linejoin="round"/>`,
	};
}

const RED = "#e10600";
const GREEN = "#16a34a";
const BLUE = "#2563eb";
const BLACK = "#111111";
const YELLOW = "#ffcc00";

const DESIGNS: Array<StaticSticker & Design> = [
	{ value: "oferta", name: "Oferta", keywords: "descuento promo precio", ...burst("OFERTA", RED) },
	{ value: "nuevo", name: "Nuevo", keywords: "lanzamiento", ...burst("NUEVO", YELLOW, BLACK) },
	{ value: "gratis", name: "Gratis", keywords: "regalo sin cargo", ...burst("GRATIS", GREEN) },
	{ value: "2x1", name: "2x1", keywords: "promo dos por uno", ...burst("2x1", BLUE) },
	{ value: "50-off", name: "50% OFF", keywords: "descuento mitad", ...burst("50% OFF", BLACK, YELLOW) },
	{ value: "wow", name: "WOW", keywords: "sorpresa", ...burst("WOW!", "#7c3aed") },
	{ value: "descuento", name: "Descuento", keywords: "promo rebaja", ...pill("DESCUENTO", RED) },
	{ value: "envio-gratis", name: "Envío gratis", keywords: "entrega", ...pill("ENVÍO GRATIS", GREEN) },
	{ value: "suscribite", name: "Suscribite", keywords: "canal youtube", ...pill("SUSCRIBITE", RED) },
	{ value: "seguinos", name: "Seguinos", keywords: "seguir redes", ...pill("SEGUINOS", BLUE) },
	{ value: "link-en-bio", name: "Link en bio", keywords: "enlace perfil", ...pill("LINK EN BIO", BLACK) },
	{ value: "comenta", name: "Comentá", keywords: "comentario", ...pill("COMENTÁ", YELLOW, BLACK) },
	{ value: "compartir", name: "Compartí", keywords: "compartir", ...pill("COMPARTÍ", "#7c3aed") },
	{ value: "flecha-derecha", name: "Flecha derecha", keywords: "señalar", ...stroke("M60 256H440M300 116L440 256L300 396", RED) },
	{ value: "flecha-izquierda", name: "Flecha izquierda", keywords: "señalar", ...stroke("M452 256H72M212 116L72 256L212 396", RED) },
	{ value: "flecha-abajo", name: "Flecha abajo", keywords: "señalar", ...stroke("M256 60V440M116 300L256 440L396 300", RED) },
	{ value: "flecha-arriba", name: "Flecha arriba", keywords: "señalar", ...stroke("M256 452V72M116 212L256 72L396 212", RED) },
	{ value: "flecha-curva", name: "Flecha curva", keywords: "señalar dibujo", ...stroke("M70 400C90 190 250 90 430 150M320 70L430 150L340 250", YELLOW) },
	{ value: "check", name: "Tilde", keywords: "si correcto listo", ...stroke("M70 270L200 400L440 120", GREEN) },
	{ value: "cruz", name: "Cruz", keywords: "no error mal", ...stroke("M110 110L400 400M400 110L110 400", RED) },
	{ value: "circulo-marcador", name: "Círculo a mano", keywords: "marcar destacar", ...stroke("M300 80C140 50 50 170 70 280C95 420 320 460 420 340C500 220 420 90 230 100", RED) },
	{ value: "subrayado", name: "Subrayado", keywords: "linea destacar", ...stroke("M40 70C180 40 360 40 520 60M90 130C230 105 340 105 460 120", YELLOW, 560, 180) },
	{
		value: "globo",
		name: "Globo de diálogo",
		keywords: "texto burbuja hablar",
		width: 512,
		height: 440,
		body: `<path d="M60 20H452Q492 20 492 60V280Q492 320 452 320H230L110 420L140 320H60Q20 320 20 280V60Q20 20 60 20Z" fill="#ffffff" stroke="${BLACK}" stroke-width="14"/>`,
	},
	{
		value: "me-gusta",
		name: "Me gusta",
		keywords: "like corazon",
		width: 512,
		height: 460,
		body: `<path d="M256 440C90 330 20 240 20 150C20 75 78 20 150 20C198 20 236 45 256 85C276 45 314 20 362 20C434 20 492 75 492 150C492 240 422 330 256 440Z" fill="${RED}" stroke="#ffffff" stroke-width="18"/>`,
	},
];

const byValue = new Map(DESIGNS.map((design) => [design.value, design]));

export const LABELS: readonly StaticSticker[] = DESIGNS.map(
	({ value, name, keywords }) => ({ value, name, keywords }),
);

export function labelSize(value: string): { width: number; height: number } | null {
	const design = byValue.get(value);
	return design ? { width: design.width, height: design.height } : null;
}

export const labelsProvider = createStaticProvider({
	id: "labels",
	stickers: LABELS,
	url: (value) => {
		const design = byValue.get(value);
		if (!design) throw new Error(`Unknown sticker: ${value}`);
		return svgDataUrl(design);
	},
});
