"use client";

import { BRAND_FONTS, useBrandKit } from "./brand-kit";

/** Editor del kit de marca (colores, tipografía y nombre). Plegado por defecto. */
export function BrandKitSection() {
	const { brand, update, reset } = useBrandKit();

	return (
		<details className="bg-accent/40 rounded-md p-2 text-xs">
			<summary className="text-muted-foreground hover:text-foreground flex cursor-pointer items-center gap-2">
				<span
					className="inline-block size-3 rounded-full"
					style={{ background: brand.primary }}
				/>
				<span
					className="inline-block size-3 rounded-full"
					style={{ background: brand.accent }}
				/>
				Kit de marca{brand.name ? `: ${brand.name}` : ""}
			</summary>

			<div className="mt-3 flex flex-col gap-2.5">
				<label className="flex flex-col gap-1">
					<span className="text-muted-foreground">Nombre de la marca</span>
					<input
						type="text"
						value={brand.name}
						placeholder="Tu marca"
						onChange={(event) => update({ name: event.target.value })}
						className="bg-background h-8 rounded-md border px-2"
					/>
				</label>

				<div className="grid grid-cols-2 gap-2">
					<label className="flex flex-col gap-1">
						<span className="text-muted-foreground">Color principal</span>
						<input
							type="color"
							value={brand.primary}
							onChange={(event) => update({ primary: event.target.value })}
							className="bg-background h-8 w-full cursor-pointer rounded-md border p-0.5"
						/>
					</label>
					<label className="flex flex-col gap-1">
						<span className="text-muted-foreground">Color de acento</span>
						<input
							type="color"
							value={brand.accent}
							onChange={(event) => update({ accent: event.target.value })}
							className="bg-background h-8 w-full cursor-pointer rounded-md border p-0.5"
						/>
					</label>
				</div>

				<label className="flex flex-col gap-1">
					<span className="text-muted-foreground">Tipografía</span>
					<select
						value={brand.font}
						onChange={(event) => update({ font: event.target.value })}
						className="bg-background h-8 rounded-md border px-2"
						style={{ fontFamily: brand.font }}
					>
						{BRAND_FONTS.map((font) => (
							<option key={font} value={font} style={{ fontFamily: font }}>
								{font}
							</option>
						))}
					</select>
				</label>

				<button
					type="button"
					onClick={reset}
					className="text-muted-foreground hover:text-foreground self-start underline"
				>
					Restablecer
				</button>
				<p className="text-muted-foreground">
					Las plantillas de texto y de proyecto usan estos colores y esta tipografía.
				</p>
			</div>
		</details>
	);
}
