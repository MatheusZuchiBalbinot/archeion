import { crc32, deflateSync } from 'node:zlib';

// The colors of one scene: the sky from top to horizon, the sun, the far and near hills, the water.
export type Palette = {
	readonly skyTop: Rgb;
	readonly skyHorizon: Rgb;
	readonly sun: Rgb;
	readonly farHills: Rgb;
	readonly nearHills: Rgb;
	readonly water: Rgb | null;
};

export type Rgb = readonly [number, number, number];

export type PhotoSpec = {
	readonly palette: Palette;
	// From 0 (left) to 1 (right), and from 0 (top) to 1 (horizon).
	readonly sunAt: readonly [number, number];
	// Different seeds draw different hills with the same palette.
	readonly seed: number;
	// As EXIF writes it: "2025:07:14 18:42:00".
	readonly takenAt: string;
};

const WIDTH = 960;
const HEIGHT = 640;
const HORIZON = 0.62;
const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const BIT_DEPTH = 8;
const COLOR_TYPE_RGB = 2;
const FILTER_NONE = 0;

/**
 * A landscape drawn from numbers (no image library): a sky that fades to the horizon, a sun with
 * a glow, two rows of hills and, for a coast, water that mirrors the sky. Saved as a PNG whose
 * eXIf chunk carries the date it was "taken", as a camera would, so the photos view has a date.
 */
export function landscapePng(spec: PhotoSpec): Uint8Array {
	const rows: Buffer[] = [];

	for (let y = 0; y < HEIGHT; y += 1) {
		const row = Buffer.alloc(1 + WIDTH * 3);

		row[0] = FILTER_NONE;

		for (let x = 0; x < WIDTH; x += 1) {
			const [red, green, blue] = pixelAt(spec, x / WIDTH, y / HEIGHT);

			row[1 + x * 3] = red;
			row[2 + x * 3] = green;
			row[3 + x * 3] = blue;
		}

		rows.push(row);
	}

	const header = Buffer.alloc(13);

	header.writeUInt32BE(WIDTH, 0);
	header.writeUInt32BE(HEIGHT, 4);
	header.writeUInt8(BIT_DEPTH, 8);
	header.writeUInt8(COLOR_TYPE_RGB, 9);

	return Buffer.concat([
		Buffer.from(PNG_SIGNATURE),
		chunk('IHDR', header),
		chunk('eXIf', exifWithDate(spec.takenAt)),
		chunk('IDAT', deflateSync(Buffer.concat(rows))),
		chunk('IEND', Buffer.alloc(0)),
	]);
}

function pixelAt(spec: PhotoSpec, x: number, y: number): Rgb {
	const { palette } = spec;
	const nearRidge = HORIZON - 0.06 + ridge(x, spec.seed + 7, 0.05);
	const farRidge = HORIZON - 0.16 + ridge(x, spec.seed, 0.09);

	if (palette.water !== null && y > HORIZON + 0.08) {
		// Water: the sky's colors, darker and rippled.
		const ripple = Math.sin(y * 180 + Math.sin(x * 40) * 2) * 0.05;

		return mix(palette.water, skyAt(spec, x, 2 * HORIZON - y), 0.35 + ripple);
	}

	if (y > nearRidge) {
		return shade(palette.nearHills, 1 - (y - nearRidge) * 0.8);
	}

	if (y > farRidge) {
		return mix(palette.farHills, palette.skyHorizon, 0.25);
	}

	return skyAt(spec, x, y);
}

function skyAt(spec: PhotoSpec, x: number, y: number): Rgb {
	const { palette, sunAt } = spec;
	const base = mix(palette.skyTop, palette.skyHorizon, Math.min(1, y / HORIZON));
	const distance = Math.hypot((x - sunAt[0]) * 1.5, y - sunAt[1]);

	if (distance < 0.045) {
		return palette.sun;
	}

	// The glow around the sun fades with distance.
	return mix(base, palette.sun, Math.max(0, 0.55 - distance * 2.2));
}

// A hill line from a few sines: smooth, never the same twice for different seeds.
function ridge(x: number, seed: number, height: number): number {
	return height * (Math.sin(x * 6 + seed) * 0.5 + Math.sin(x * 13 + seed * 2) * 0.3 + Math.sin(x * 29 + seed * 3) * 0.2);
}

function mix(from: Rgb, to: Rgb, amount: number): Rgb {
	const weight = Math.max(0, Math.min(1, amount));

	return [
		channel(from[0] + (to[0] - from[0]) * weight),
		channel(from[1] + (to[1] - from[1]) * weight),
		channel(from[2] + (to[2] - from[2]) * weight),
	];
}

function shade(color: Rgb, factor: number): Rgb {
	return [channel(color[0] * factor), channel(color[1] * factor), channel(color[2] * factor)];
}

function channel(value: number): number {
	return Math.max(0, Math.min(255, Math.round(value)));
}

function chunk(type: string, data: Buffer): Buffer {
	const length = Buffer.alloc(4);
	const typeAndData = Buffer.concat([Buffer.from(type, 'ascii'), data]);
	const checksum = Buffer.alloc(4);

	length.writeUInt32BE(data.length);
	checksum.writeUInt32BE(crc32(typeAndData));

	return Buffer.concat([length, typeAndData, checksum]);
}

// A little-endian TIFF block: IFD0 points at the EXIF IFD, which holds DateTimeOriginal (0x9003).
function exifWithDate(takenAt: string): Buffer {
	const date = Buffer.from(`${takenAt}\0`, 'ascii');
	const exifIfdAt = 26;
	const dateAt = 44;
	const header = [0x49, 0x49, 0x2a, 0x00, 0x08, 0x00, 0x00, 0x00];
	const firstIfd = [0x01, 0x00, 0x69, 0x87, 0x04, 0x00, 0x01, 0x00, 0x00, 0x00, exifIfdAt, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00];
	const exifIfd = [0x01, 0x00, 0x03, 0x90, 0x02, 0x00, date.length, 0x00, 0x00, 0x00, dateAt, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00];

	return Buffer.concat([Buffer.from([...header, ...firstIfd, ...exifIfd]), date]);
}
