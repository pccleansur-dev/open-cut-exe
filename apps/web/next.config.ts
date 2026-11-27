import type { NextConfig } from "next";
import { withBotId } from "botid/next/config";
import { withContentCollections } from "@content-collections/next";

// Compilación para el instalador de escritorio (OPENCUT_DESKTOP_BUILD=1): usa su propia carpeta
// de salida para no pisar el `.next` del servidor de desarrollo, y no se detiene por errores de
// tipos heredados del proyecto original (archivos de pruebas y migraciones).
const isDesktopBuild = process.env.OPENCUT_DESKTOP_BUILD === "1";

// En la imagen Docker tampoco: los tipos se revisan aparte con tsc (ver errores heredados).
const skipTypeCheck = process.env.OPENCUT_SKIP_TYPECHECK === "1";

const nextConfig: NextConfig = {
	...(skipTypeCheck && { typescript: { ignoreBuildErrors: true } }),
	compiler: {
		removeConsole: process.env.NODE_ENV === "production",
	},
	reactStrictMode: true,
	productionBrowserSourceMaps: !isDesktopBuild,
	output: "standalone",
	...(isDesktopBuild && {
		distDir: ".next-desktop",
		typescript: { ignoreBuildErrors: true },
	}),
	images: {
		remotePatterns: [
			{
				protocol: "https",
				hostname: "plus.unsplash.com",
			},
			{
				protocol: "https",
				hostname: "images.unsplash.com",
			},
			{
				protocol: "https",
				hostname: "images.marblecms.com",
			},
			{
				protocol: "https",
				hostname: "lh3.googleusercontent.com",
			},
			{
				protocol: "https",
				hostname: "avatars.githubusercontent.com",
			},
			{
				protocol: "https",
				hostname: "api.iconify.design",
			},
			{
				protocol: "https",
				hostname: "api.simplesvg.com",
			},
			{
				protocol: "https",
				hostname: "api.unisvg.com",
			},
			{
				protocol: "https",
				hostname: "cdn.brandfetch.io",
			},
		],
	},
};

export default withContentCollections(withBotId(nextConfig));
