"use client";

import { useEffect } from "react";
import { useEditor } from "@/editor/use-editor";
import { installDemoTools } from "@/dev/demo-tools";
import { useAutoBackup } from "@/services/storage/use-auto-backup";
import { Separator } from "@/components/ui/separator";
import { type Tab, useAssetsPanelStore } from "@/components/editor/panels/assets/assets-panel-store";
import { TabBar } from "./tabbar";
import { Captions } from "@/subtitles/components/assets-view";
import { MediaView } from "./views/assets";
import { SettingsView } from "./views/settings";
import { SoundsView } from "@/sounds/components/assets-view";
import { StickersView } from "@/stickers/components/assets-view";
import { TextView } from "@/text/components/assets-view";
import { EffectsView } from "@/effects/components/assets-view";
import { TransitionsView } from "@/transitions/components/assets-view";
import { AdjustmentView } from "@/adjustments/components/assets-view";

export function AssetsPanel() {
	const { activeTab } = useAssetsPanelStore();
	const editor = useEditor();
	useAutoBackup();

	// SOLO DESARROLLO: herramientas para montar proyectos de demostración (ver src/dev).
	useEffect(() => {
		if (process.env.NODE_ENV !== "development") return;
		installDemoTools(editor);
	}, [editor]);

	const viewMap: Record<Tab, React.ReactNode> = {
		media: <MediaView />,
		sounds: <SoundsView />,
		text: <TextView />,
		stickers: <StickersView />,
		effects: <EffectsView />,
		transitions: <TransitionsView />,
		captions: <Captions />,
		adjustment: <AdjustmentView />,
		settings: <SettingsView />,
	};

	return (
		<div className="panel bg-background flex h-full rounded-sm border overflow-hidden">
			<TabBar />
			<Separator orientation="vertical" />
			<div className="flex-1 overflow-hidden">{viewMap[activeTab]}</div>
		</div>
	);
}
