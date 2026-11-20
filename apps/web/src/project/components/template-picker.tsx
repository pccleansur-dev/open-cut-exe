"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useEditor } from "@/editor/use-editor";
import { loadBrandKit } from "@/brand/brand-kit";
import { PROJECT_TEMPLATES, createProjectFromTemplate } from "@/project/templates";

/** Botón "Plantillas": crea un proyecto nuevo a partir de un formato predefinido. */
export function TemplatePickerButton() {
	const editor = useEditor();
	const router = useRouter();
	const [open, setOpen] = useState(false);
	const [creatingId, setCreatingId] = useState<string | null>(null);

	const handlePick = async (templateId: string) => {
		const template = PROJECT_TEMPLATES.find((item) => item.id === templateId);
		if (!template) return;
		setCreatingId(templateId);
		try {
			const projectId = await createProjectFromTemplate({
				editor,
				template,
				brand: loadBrandKit(),
			});
			setOpen(false);
			router.push(`/editor/${projectId}`);
		} catch (error) {
			toast.error(
				error instanceof Error ? error.message : "No se pudo crear el proyecto",
			);
		} finally {
			setCreatingId(null);
		}
	};

	return (
		<Popover open={open} onOpenChange={setOpen}>
			<PopoverTrigger asChild>
				<Button size="lg" variant="outline" className="flex px-5 md:px-6">
					<span className="text-sm font-medium">Plantillas</span>
				</Button>
			</PopoverTrigger>
			<PopoverContent align="end" className="flex w-80 flex-col gap-1 p-2">
				<p className="text-muted-foreground px-2 py-1 text-xs">
					Empieza con un formato listo. Usa tu kit de marca (colores y tipografía).
				</p>
				{PROJECT_TEMPLATES.map((template) => (
					<button
						key={template.id}
						type="button"
						disabled={creatingId !== null}
						onClick={() => handlePick(template.id)}
						className="hover:bg-accent flex items-center justify-between gap-3 rounded-md px-2 py-2 text-left disabled:opacity-60"
					>
						<span className="flex flex-col">
							<span className="text-sm font-medium">
								{creatingId === template.id ? "Creando…" : template.name}
							</span>
							<span className="text-muted-foreground text-xs">{template.description}</span>
						</span>
						<span className="text-muted-foreground shrink-0 text-xs tabular-nums">
							{template.width}×{template.height}
						</span>
					</button>
				))}
			</PopoverContent>
		</Popover>
	);
}
