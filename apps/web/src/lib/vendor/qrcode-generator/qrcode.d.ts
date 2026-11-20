type TypeNumber = number;
type ErrorCorrectionLevel = "L" | "M" | "Q" | "H";

interface QRCode {
	addData(data: string, mode?: "Numeric" | "Alphanumeric" | "Byte" | "Kanji"): void;
	make(): void;
	getModuleCount(): number;
	isDark(row: number, col: number): boolean;
	createSvgTag(opts?: { cellSize?: number; margin?: number; scalable?: boolean }): string;
	createSvgTag(cellSize?: number, margin?: number): string;
}

declare const qrcode: (typeNumber: TypeNumber, errorCorrectionLevel: ErrorCorrectionLevel) => QRCode;
export default qrcode;
