// The WCAG 2 contrast of the colours the stylesheets define, as `oklch()` (with an alpha or not).

type Rgb = readonly [number, number, number];

type Color = {
	readonly rgb: Rgb;
	readonly alpha: number;
};

const OKLCH = /^oklch\(\s*([\d.]+)\s+([\d.]+)\s+([\d.]+)(?:\s*\/\s*([\d.]+)%)?\s*\)$/;
const PERCENT = 100;

/**
 * The colour of an `oklch()` value in sRGB, or null for anything else (a var(), a color-mix()).
 */
export function parseOklch(value: string): Color | null {
	const match = OKLCH.exec(value.trim());

	if (match === null) {
		return null;
	}

	const [lightness, chroma, hue, alpha] = match.slice(1).map((part) => (part === undefined ? undefined : Number(part)));

	return { rgb: oklchToSrgb(lightness ?? 0, chroma ?? 0, hue ?? 0), alpha: alpha === undefined ? 1 : alpha / PERCENT };
}

/**
 * The contrast ratio of a colour over a background, the colour's alpha blended in first.
 */
export function contrastRatio(foreground: Color, background: Color): number {
	const blended = foreground.rgb.map(
		(channel, index) => channel * foreground.alpha + (background.rgb[index] ?? 0) * (1 - foreground.alpha),
	);
	const lighter = Math.max(luminance(blended), luminance(background.rgb));
	const darker = Math.min(luminance(blended), luminance(background.rgb));

	return (lighter + 0.05) / (darker + 0.05);
}

function oklchToSrgb(lightness: number, chroma: number, hue: number): Rgb {
	const a = chroma * Math.cos((hue * Math.PI) / 180);
	const b = chroma * Math.sin((hue * Math.PI) / 180);
	const l = (lightness + 0.3963377774 * a + 0.2158037573 * b) ** 3;
	const m = (lightness - 0.1055613458 * a - 0.0638541728 * b) ** 3;
	const s = (lightness - 0.0894841775 * a - 1.291485548 * b) ** 3;

	return [
		encode(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s),
		encode(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s),
		encode(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s),
	];
}

// Linear light to the sRGB curve, clipped to the gamut.
function encode(linear: number): number {
	const clipped = Math.min(Math.max(linear, 0), 1);

	return clipped <= 0.0031308 ? 12.92 * clipped : 1.055 * clipped ** (1 / 2.4) - 0.055;
}

function luminance(rgb: ReadonlyArray<number>): number {
	const [red = 0, green = 0, blue = 0] = rgb.map((channel) =>
		channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4,
	);

	return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
}
