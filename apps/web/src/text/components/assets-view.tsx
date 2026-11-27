"use client";

import { useMemo, useState } from "react";
import { toast } from "sonner";
import { DraggableItem } from "@/components/editor/panels/assets/draggable-item";
import { PanelView } from "@/components/editor/panels/assets/views/base-panel";
import { Slider } from "@/components/ui/slider";
import { useEditor } from "@/editor/use-editor";
import { DEFAULTS } from "@/timeline/defaults";
import { buildTextElement } from "@/timeline/element-utils";
import type { MediaTime } from "@/wasm";
import { cn } from "@/utils/ui";
import {
	TEXT_ANIMATIONS,
	applyTextAnimation,
	removeTextAnimation,
	type TextAnimationSide,
} from "@/text/animations";
import { TEXT_TEMPLATES, insertTextTemplate } from "@/text/templates";
import { TEXT_PREVIEW_CSS } from "@/text/preview-css";
import { applyBrand, useBrandKit } from "@/brand/brand-kit";
import { BrandKitSection } from "@/brand/brand-kit-section";

function SectionTitle({ children }: { children: React.ReactNode }) {
	return (
		<span className="text-muted-foreground text-xs font-medium">{children}</span>
	);
}

export function TextView() {
	const editor = useEditor();
	const [side, setSide] = useState<TextAnimationSide>("both");
	const [seconds, setSeconds] = useState(0.4);
	const { brand } = useBrandKit();
	const templates = useMemo(
		() => TEXT_TEMPLATES.map((template) => applyBrand(template, brand)),
		[brand],
	);

	const handleAddToTimeline = ({ currentTime }: { currentTime: MediaTime }) => {
		const activeScene = editor.scenes.getActiveScene();
		if (!activeScene) return;

		const element = buildTextElement({
			raw: DEFAULTS.text.element,
			startTime: currentTime,
		});

		editor.timeline.insertElement({
			element,
			placement: { mode: "auto" },
		});
	};

	const report = (result: { ok: boolean; message: string }) => {
		if (result.ok) toast.success(result.message);
		else toast.error(result.message);
	};

	return (
		<PanelView title="Texto">
			<style>{TEXT_PREVIEW_CSS}</style>
			<div className="flex flex-col gap-5">
				<div className="flex flex-col gap-2">
					<SectionTitle>Texto simple</SectionTitle>
					<div className="w-28">
						<DraggableItem
							name="Default text"
							preview={
								<div className="bg-accent flex size-full items-center justify-center rounded">
									<span className="text-xs select-none">Default text</span>
								</div>
							}
							dragData={{
								id: "temp-text-id",
								type: DEFAULTS.text.element.type,
								name: DEFAULTS.text.element.name,
								content: "Default text",
							}}
							aspectRatio={1}
							onAddToTimeline={handleAddToTimeline}
							shouldShowLabel={false}
						/>
					</div>
				</div>

				<div className="flex flex-col gap-2">
					<SectionTitle>Plantillas</SectionTitle>
				<BrandKitSection />
					<div
						className="grid gap-2"
						style={{ gridTemplateColumns: "repeat(auto-fill, minmax(96px, 1fr))" }}
					>
						{templates.map((template) => (
							<button
								key={template.id}
								type="button"
								title={`Añadir «${template.name}» en el cursor`}
								onClick={() => {
									insertTextTemplate({ editor, template });
									toast.success(`«${template.name}» añadida`);
								}}
								className="pv-btn bg-accent hover:ring-primary/50 flex aspect-square flex-col items-center justify-center gap-2 rounded-md p-2 ring-1 ring-transparent transition"
							>
								<div className="flex h-12 w-full items-center justify-center overflow-hidden">
									<span
										className="pv-layer max-w-full truncate rounded px-1.5 py-0.5 text-sm leading-tight"
										style={
											{
												"--pv-name": `pv-tpl-${template.id}`,
												color: template.previewStyle.color,
												background: template.previewStyle.background,
												fontFamily: template.previewStyle.fontFamily,
												fontWeight: template.previewStyle.fontWeight,
											} as React.CSSProperties
										}
									>
										{template.content.split(" ")[0]}
									</span>
								</div>
								<span className="text-muted-foreground text-[11px]">
									{template.name}
								</span>
							</button>
						))}
					</div>
				</div>

				<div className="flex flex-col gap-3">
					<SectionTitle>Animaciones (selecciona un texto)</SectionTitle>
					<div className="bg-accent grid grid-cols-3 gap-1 rounded-md p-1">
						{(
							[
								["in", "Entrada"],
								["out", "Salida"],
								["both", "Ambas"],
							] as const
						).map(([value, label]) => (
							<button
								key={value}
								type="button"
								onClick={() => setSide(value)}
								className={cn(
									"rounded px-2 py-1.5 text-xs transition-colors",
									side === value
										? "bg-background text-foreground shadow-sm"
										: "text-muted-foreground hover:text-foreground",
								)}
							>
								{label}
							</button>
						))}
					</div>
					<div className="flex flex-col gap-2">
						<div className="flex items-center justify-between">
							<span className="text-muted-foreground text-xs">Duración</span>
							<span className="text-xs tabular-nums">{seconds.toFixed(1)} s</span>
						</div>
						<Slider
							min={0.2}
							max={1.5}
							step={0.1}
							value={[seconds]}
							onValueChange={([value]) => setSeconds(value)}
						/>
					</div>
					<div
						className="grid gap-2"
						style={{ gridTemplateColumns: "repeat(auto-fill, minmax(80px, 1fr))" }}
					>
						{TEXT_ANIMATIONS.map((animation) => (
							<button
								key={animation.id}
								type="button"
								onClick={() =>
									report(
										applyTextAnimation({
											editor,
											animationId: animation.id,
											side,
											seconds,
										}),
									)
								}
								className="pv-btn bg-accent hover:ring-primary/50 flex flex-col gap-1 rounded-md p-1 ring-1 ring-transparent transition"
							>
								<div className="relative flex aspect-[4/3] w-full items-center justify-center overflow-hidden rounded bg-black">
									<span
										className="pv-layer text-sm font-bold text-white"
										style={{ "--pv-name": `pv-ta-${animation.id}` } as React.CSSProperties}
									>
										Texto
									</span>
								</div>
								<span className="pb-0.5 text-[11px]">{animation.name}</span>
							</button>
						))}
					</div>
					<button
						type="button"
						onClick={() => report(removeTextAnimation({ editor }))}
						className="text-destructive hover:bg-destructive/10 rounded-md border border-dashed px-3 py-2 text-xs transition-colors"
					>
						Quitar animación
					</button>
				</div>
			</div>
		</PanelView>
	);
}
