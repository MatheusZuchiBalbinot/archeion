import { encode } from 'uqr';

export type QrCode = {
	// Modules per side, the quiet border included.
	readonly size: number;
	// One SVG path drawing every dark module as a 1×1 square.
	readonly path: string;
};

// The quiet zone scanners need around the code, in modules.
const QUIET_ZONE = 2;

/**
 * A QR code for a text (a link), as an SVG path: medium error correction, which survives a printed
 * code getting a little scuffed.
 */
export function qrCodeOf(text: string): QrCode {
	const { data, size } = encode(text, { ecc: 'M', border: QUIET_ZONE });
	const squares = data.flatMap((row, y) => row.flatMap((isDark, x) => (isDark ? [`M${String(x)} ${String(y)}h1v1h-1z`] : [])));

	return { size, path: squares.join('') };
}
