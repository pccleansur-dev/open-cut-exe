"use client";

import { useState } from "react";
import { TransitionTopIcon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import {
	Popover,
	PopoverContent,
	PopoverTrigger,
} from "@/components/ui/popover";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Progress } from "@/components/ui/progress";
import { Checkbox } from "@/components/ui/checkbox";
import { cn } from "@/utils/ui";
import {
	getExportMimeType,
	getExportFileExtension,
	downloadBuffer,
} from "@/export";
import { Check, Copy, Download, RotateCcw } from "lucide-react";
import {
	EXPORT_FORMAT_VALUES,
	EXPORT_QUALITY_VALUES,
	type ExportFormat,
	type ExportQuality,
} from "@/export";
import {
	Section,
	SectionContent,
	SectionHeader,
	SectionTitle,
} from "@/components/section";
import { useEditor } from "@/editor/use-editor";
import { DEFAULT_EXPORT_OPTIONS } from "@/export/defaults";
import {
	EXPORT_PROFILES,
	checkProfile,
	estimateFileSizeMB,
	getExportProfile,
	resolveProfileVideo,
	type ExportFpsChoice,
	type ExportPlatform,
	type SpecOrigin,
} from "@/export/profiles";
import { frameRateToFloat } from "@/fps/utils";
import { toast } from "sonner";
import { exportProjectBackup } from "@/services/storage/project-backup";
import { AutoBackupSection } from "@/services/storage/components/auto-backup-section";
import { TICKS_PER_SECOND } from "@/wasm";

const PLATFORM_ORDER: { id: ExportPlatform; label: string }[] = [
	{ id: "tiktok", label: "TikTok" },
	{ id: "instagram", label: "Instagram" },
	{ id: "facebook", label: "Facebook" },
	{ id: "youtube", label: "YouTube" },
];

const ORIGIN_LABEL: Record<SpecOrigin, string> = {
	official: "oficial",
	"official-summary": "oficial (resumen)",
	convention: "convención",
	recommendation: "recomendado",
};

function isExportFormat(value: string): value is ExportFormat {
	return EXPORT_FORMAT_VALUES.some((formatValue) => formatValue === value);
}

function isExportQuality(value: string): value is ExportQuality {
	return EXPORT_QUALITY_VALUES.some((qualityValue) => qualityValue === value);
}

export function ExportButton() {
	const [isExportPopoverOpen, setIsExportPopoverOpen] = useState(false);
	const editor = useEditor();
	const activeProject = useEditor((e) => e.project.getActiveOrNull());
	const hasProject = !!activeProject;

	const handlePopoverOpenChange = ({ open }: { open: boolean }) => {
		if (!open) {
			editor.project.cancelExport();
			editor.project.clearExportState();
		}
		setIsExportPopoverOpen(open);
	};

	return (
		<Popover
			open={isExportPopoverOpen}
			onOpenChange={(open) => handlePopoverOpenChange({ open })}
		>
			<PopoverTrigger asChild>
				<button
					type="button"
					className={cn(
						"flex items-center gap-1.5 rounded-md bg-[#38BDF8] px-[0.12rem] py-[0.12rem] text-white",
						hasProject ? "cursor-pointer" : "cursor-not-allowed opacity-50",
					)}
					onClick={hasProject ? () => setIsExportPopoverOpen(true) : undefined}
					disabled={!hasProject}
					onKeyDown={(event) => {
						if (hasProject && (event.key === "Enter" || event.key === " ")) {
							event.preventDefault();
							setIsExportPopoverOpen(true);
						}
					}}
				>
					<div className="relative flex items-center gap-1.5 rounded-[0.6rem] bg-linear-270 from-[#2567EC] to-[#37B6F7] px-4 py-1 shadow-[0_1px_3px_0px_rgba(0,0,0,0.65)]">
						<HugeiconsIcon icon={TransitionTopIcon} className="z-50 size-3.5" />
						<span className="z-50 text-[0.875rem]">Export</span>
						<div className="absolute top-0 left-0 z-10 flex size-full items-center justify-center rounded-[0.6rem] bg-linear-to-t from-white/0 to-white/50">
							<div className="absolute top-[0.08rem] z-50 h-[calc(100%-2px)] w-[calc(100%-2px)] rounded-[0.6rem] bg-linear-270 from-[#2567EC] to-[#37B6F7]"></div>
						</div>
					</div>
				</button>
			</PopoverTrigger>
			{hasProject && <ExportPopover onOpenChange={setIsExportPopoverOpen} />}
		</Popover>
	);
}

function ExportPopover({
	onOpenChange,
}: {
	onOpenChange: (open: boolean) => void;
}) {
	const editor = useEditor();
	const activeProject = useEditor((e) => e.project.getActive());
	const exportState = useEditor((e) => e.project.getExportState());
	const { isExporting, progress, result: exportResult } = exportState;
	const [format, setFormat] = useState<ExportFormat>(
		DEFAULT_EXPORT_OPTIONS.format,
	);
	const [quality, setQuality] = useState<ExportQuality>(
		DEFAULT_EXPORT_OPTIONS.quality,
	);
	const [shouldIncludeAudio, setShouldIncludeAudio] = useState<boolean>(
		DEFAULT_EXPORT_OPTIONS.includeAudio ?? true,
	);
	const [isBackingUp, setIsBackingUp] = useState(false);
	const [profileId, setProfileId] = useState<string>("custom");
	const [fpsChoice, setFpsChoice] = useState<"project" | ExportFpsChoice>("project");
	const profile = getExportProfile(profileId);
	const totalDuration = useEditor((e) => e.timeline.getTotalDuration());
	const durationSeconds = totalDuration / TICKS_PER_SECOND;

	const handleExport = async () => {
		if (!activeProject) return;

		// Con un perfil, la plataforma manda: formato, fps, bitrates y GOP salen de sus requisitos.
		const profileVideo = profile
			? resolveProfileVideo({ profile, fps: fpsChoice === 60 ? 60 : 30 })
			: null;
		const options =
			profile && profileVideo
				? {
						format: "mp4" as const,
						quality: "high" as const,
						fps: { numerator: Math.round(profileVideo.fps), denominator: 1 },
						includeAudio: shouldIncludeAudio,
						videoBitrate: Math.round(profileVideo.videoBitrateMbps * 1_000_000),
						audioBitrate: profile.audioBitrateKbps * 1000,
						audioSampleRate: profile.audioSampleRate,
						keyFrameInterval: profile.keyFrameIntervalSeconds,
					}
				: {
						format,
						quality,
						fps:
							fpsChoice === "project"
								? activeProject.settings.fps
								: { numerator: fpsChoice, denominator: 1 },
						includeAudio: shouldIncludeAudio,
					};
		const exportFormat = options.format;

		const result = await editor.project.export({ options });

		if (result.cancelled) {
			editor.project.clearExportState();
			return;
		}

		if (result.success && result.buffer) {
			downloadBuffer({
				buffer: result.buffer,
				filename: `${activeProject.metadata.name}${profile ? ` - ${profile.platformLabel}` : ""}${fpsChoice === 60 ? " 60fps" : ""}${getExportFileExtension({ format: exportFormat })}`,
				mimeType: getExportMimeType({ format: exportFormat }),
			});

			editor.project.clearExportState();
			onOpenChange(false);
		}
	};

	const handleBackup = async () => {
		if (!activeProject) return;
		setIsBackingUp(true);
		try {
			const { blob, fileName, mediaCount } = await exportProjectBackup({
				projectId: activeProject.metadata.id,
			});
			const url = URL.createObjectURL(blob);
			const link = document.createElement("a");
			link.href = url;
			link.download = fileName;
			link.click();
			setTimeout(() => URL.revokeObjectURL(url), 10_000);
			toast.success(`Respaldo guardado (${mediaCount} medios): ${fileName}`);
		} catch (error) {
			toast.error(error instanceof Error ? error.message : "No se pudo crear el respaldo");
		} finally {
			setIsBackingUp(false);
		}
	};

	const handleCancel = () => {
		editor.project.cancelExport();
	};

	return (
		<PopoverContent className="bg-background mr-4 flex max-h-[80vh] w-[22rem] flex-col overflow-y-auto p-0">
			{exportResult && !exportResult.success ? (
				<ExportError
					error={exportResult.error || "Unknown error occurred"}
					onRetry={handleExport}
				/>
			) : (
				<>
					<div className="flex items-center justify-between p-3 border-b">
						<h3 className="font-medium text-sm">
							{isExporting ? "Exporting project" : "Export project"}
						</h3>
					</div>

					<div className="flex flex-col gap-4">
						{!isExporting && (
							<>
								<div className="flex flex-col">
									<ProfilePicker
										profileId={profileId}
										onChange={setProfileId}
										fpsChoice={fpsChoice}
										onFpsChange={setFpsChoice}
										canvasWidth={activeProject.settings.canvasSize.width}
										canvasHeight={activeProject.settings.canvasSize.height}
										durationSeconds={durationSeconds}
										projectFps={frameRateToFloat(activeProject.settings.fps)}
									/>

									{!profile && (
										<>
									<Section
										collapsible
										defaultOpen={false}
										showTopBorder={false}
									>
										<SectionHeader>
											<SectionTitle>Formato</SectionTitle>
										</SectionHeader>
										<SectionContent>
											<RadioGroup
												value={format}
												onValueChange={(value) => {
													if (isExportFormat(value)) {
														setFormat(value);
													}
												}}
											>
												<div className="flex items-center space-x-2">
													<RadioGroupItem value="mp4" id="mp4" />
													<Label htmlFor="mp4">
														MP4 (H.264) - Better compatibility
													</Label>
												</div>
												<div className="flex items-center space-x-2">
													<RadioGroupItem value="webm" id="webm" />
													<Label htmlFor="webm">
														WebM (VP9) - Smaller file size
													</Label>
												</div>
											</RadioGroup>
										</SectionContent>
									</Section>

									<Section collapsible defaultOpen={false}>
										<SectionHeader>
											<SectionTitle>Calidad</SectionTitle>
										</SectionHeader>
										<SectionContent>
											<RadioGroup
												value={quality}
												onValueChange={(value) => {
													if (isExportQuality(value)) {
														setQuality(value);
													}
												}}
											>
												<div className="flex items-center space-x-2">
													<RadioGroupItem value="low" id="low" />
													<Label htmlFor="low">Baja: archivo más chico</Label>
												</div>
												<div className="flex items-center space-x-2">
													<RadioGroupItem value="medium" id="medium" />
													<Label htmlFor="medium">Media: equilibrada</Label>
												</div>
												<div className="flex items-center space-x-2">
													<RadioGroupItem value="high" id="high" />
													<Label htmlFor="high">Alta: recomendada</Label>
												</div>
												<div className="flex items-center space-x-2">
													<RadioGroupItem value="very_high" id="very_high" />
													<Label htmlFor="very_high">
														Very high - Largest file size
													</Label>
												</div>
											</RadioGroup>
										</SectionContent>
									</Section>
										</>
									)}

									<Section collapsible defaultOpen={false}>
										<SectionHeader>
											<SectionTitle>Audio</SectionTitle>
										</SectionHeader>
										<SectionContent>
											<div className="flex items-center space-x-2">
												<Checkbox
													id="include-audio"
													checked={shouldIncludeAudio}
													onCheckedChange={(checked) =>
														setShouldIncludeAudio(!!checked)
													}
												/>
												<Label htmlFor="include-audio">
													Incluir audio
												</Label>
											</div>
										</SectionContent>
									</Section>
								</div>

								<AutoBackupSection />

								<div className="px-3">
									<Button
										variant="outline"
										size="sm"
										className="w-full text-xs"
										disabled={isBackingUp}
										onClick={handleBackup}
										title="Guarda el proyecto y sus medios en un archivo .opencutproject"
									>
										{isBackingUp ? "Creando respaldo…" : "Guardar respaldo del proyecto"}
									</Button>
								</div>

								<div className="p-3 pt-0">
									<Button onClick={handleExport} className="w-full gap-2">
										<Download className="size-4" />
										Exportar
									</Button>
								</div>
							</>
						)}

						{isExporting && (
							<div className="space-y-4 p-3">
								<div className="flex flex-col gap-2">
									<div className="flex items-center justify-between text-center">
										<p className="text-muted-foreground text-sm">
											{Math.round(progress * 100)}%
										</p>
										<p className="text-muted-foreground text-sm">100%</p>
									</div>
									<Progress value={progress * 100} className="w-full" />
								</div>

								<Button
									variant="outline"
									className="w-full rounded-md"
									onClick={handleCancel}
								>
									Cancelar
								</Button>
							</div>
						)}
					</div>
				</>
			)}
		</PopoverContent>
	);
}

function ProfilePicker({
	profileId,
	onChange,
	fpsChoice,
	onFpsChange,
	canvasWidth,
	canvasHeight,
	durationSeconds,
	projectFps,
}: {
	profileId: string;
	onChange: (id: string) => void;
	fpsChoice: "project" | ExportFpsChoice;
	onFpsChange: (fps: "project" | ExportFpsChoice) => void;
	canvasWidth: number;
	canvasHeight: number;
	durationSeconds: number;
	projectFps: number;
}) {
	const profile = getExportProfile(profileId);
	// Con un perfil, "proyecto" equivale a los 30 fps del perfil.
	const effectiveFps: ExportFpsChoice = fpsChoice === 60 ? 60 : 30;
	const video = profile ? resolveProfileVideo({ profile, fps: effectiveFps }) : null;
	const checks = profile
		? checkProfile({
				profile,
				canvasWidth,
				canvasHeight,
				durationSeconds,
				projectFps,
				fps: effectiveFps,
			})
		: [];
	const fpsOptions: { value: "project" | ExportFpsChoice; label: string }[] = [
		...(profile ? [] : [{ value: "project" as const, label: `Proyecto (${projectFps})` }]),
		{ value: 30, label: "30 fps" },
		{ value: 60, label: "60 fps" },
	];

	return (
		<div className="flex flex-col gap-3 border-b p-3">
			<div className="flex flex-col gap-1.5">
				<Label htmlFor="export-profile" className="text-xs">
					Perfil de plataforma
				</Label>
				<select
					id="export-profile"
					value={profileId}
					onChange={(event) => onChange(event.target.value)}
					className="bg-accent text-foreground h-9 w-full rounded-md px-2 text-sm"
				>
					<option value="custom">Personalizado (elijo yo)</option>
					{PLATFORM_ORDER.map((platform) => (
						<optgroup key={platform.id} label={platform.label}>
							{EXPORT_PROFILES.filter((item) => item.platform === platform.id).map(
								(item) => (
									<option key={item.id} value={item.id}>
										{item.name}
									</option>
								),
							)}
						</optgroup>
					))}
				</select>
				<span className="mt-1.5 text-xs">Fotogramas por segundo</span>
				<div
					className="bg-accent grid gap-1 rounded-md p-1"
					style={{ gridTemplateColumns: `repeat(${fpsOptions.length}, minmax(0, 1fr))` }}
				>
					{fpsOptions.map((option) => (
						<button
							key={option.value}
							type="button"
							onClick={() => onFpsChange(option.value)}
							className={cn(
								"rounded px-2 py-1.5 text-xs transition-colors",
								(profile ? effectiveFps === option.value : fpsChoice === option.value)
									? "bg-background text-foreground shadow-sm"
									: "text-muted-foreground hover:text-foreground",
							)}
						>
							{option.label}
						</button>
					))}
				</div>
			</div>

			{profile && (
				<div className="flex flex-col gap-2 text-xs">
					<p className="text-muted-foreground">
						{profile.description}. Ajustes tomados de los requisitos de la plataforma:
					</p>
					<ul className="bg-accent/50 grid grid-cols-2 gap-x-3 gap-y-1 rounded-md p-2">
						<li>
							<span className="text-muted-foreground">Tamaño </span>
							{profile.width}×{profile.height}
						</li>
						<li>
							<span className="text-muted-foreground">Fotogramas </span>
							{video?.fps} fps
						</li>
						<li>
							<span className="text-muted-foreground">Video </span>
							H.264 · {video?.videoBitrateMbps} Mbps
						</li>
						<li>
							<span className="text-muted-foreground">Audio </span>
							AAC {profile.audioBitrateKbps} kbps · {profile.audioSampleRate / 1000} kHz
						</li>
						<li>
							<span className="text-muted-foreground">Duración máx. </span>
							{profile.maxDurationSeconds === null
								? "sin dato"
								: profile.maxDurationSeconds >= 60
									? `${Math.round(profile.maxDurationSeconds / 60)} min`
									: `${profile.maxDurationSeconds} s`}
						</li>
						<li>
							<span className="text-muted-foreground">Peso aprox. </span>
							{Math.max(1, Math.round(estimateFileSizeMB({ profile, durationSeconds, fps: effectiveFps })))} MB
						</li>
					</ul>

					<ul className="flex flex-col gap-1">
						{checks.map((check) => (
							<li
								key={check.message}
								className={cn(
									"flex gap-1.5",
									check.level === "warning" ? "text-amber-400" : "text-muted-foreground",
								)}
							>
								<span aria-hidden>{check.level === "warning" ? "⚠" : "✓"}</span>
								<span>{check.message}</span>
							</li>
						))}
					</ul>

					<details className="text-muted-foreground">
						<summary className="hover:text-foreground cursor-pointer">
							Notas y fuentes
						</summary>
						<ul className="mt-1.5 flex list-disc flex-col gap-1 pl-4">
							{profile.notes.map((note) => (
								<li key={note}>{note}</li>
							))}
						</ul>
						<ul className="mt-2 flex flex-col gap-1">
							{profile.sources.map((source) => (
								<li key={source.url}>
									<a
										href={source.url}
										target="_blank"
										rel="noreferrer"
										className="hover:text-foreground underline"
									>
										{source.label}
									</a>{" "}
									<span>({ORIGIN_LABEL[source.origin]})</span>
								</li>
							))}
						</ul>
						<p className="mt-2">
							Origen de los datos: tamaño {ORIGIN_LABEL[profile.origins.resolution]}
							{profile.origins.duration
								? `, duración ${ORIGIN_LABEL[profile.origins.duration]}`
								: ""}
							, bitrate {ORIGIN_LABEL[profile.origins.bitrate]}.
						</p>
					</details>
				</div>
			)}
		</div>
	);
}

function ExportError({
	error,
	onRetry,
}: {
	error: string;
	onRetry: () => void;
}) {
	const [copied, setCopied] = useState(false);

	const handleCopy = async () => {
		await navigator.clipboard.writeText(error);
		setCopied(true);
		setTimeout(() => setCopied(false), 1000);
	};

	return (
		<div className="space-y-4 p-3">
			<div className="flex flex-col gap-1.5">
				<p className="text-destructive text-sm font-medium">Export failed</p>
				<p className="text-muted-foreground text-xs">{error}</p>
			</div>

			<div className="flex gap-2">
				<Button
					variant="outline"
					size="sm"
					className="h-8 flex-1 text-xs"
					onClick={handleCopy}
				>
					{copied ? <Check className="text-constructive" /> : <Copy />}
					Copiar
				</Button>
				<Button
					variant="outline"
					size="sm"
					className="h-8 flex-1 text-xs"
					onClick={onRetry}
				>
					<RotateCcw />
					Reintentar
				</Button>
			</div>
		</div>
	);
}
