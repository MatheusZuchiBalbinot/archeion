const BYTE_UNITS = ['byte', 'kilobyte', 'megabyte', 'gigabyte'] as const;
// Decimal (SI), the units Intl writes: "8.4 MB" is 8,400,000 bytes, as the labels say.
const BYTES_PER_UNIT = 1000;

/**
 * A file size for people, in the given language: "87,3 MB", "1.5 kB".
 */
export function formatBytes(bytes: number, locale: string): string {
	let value = bytes;
	let unitIndex = 0;

	while (value >= BYTES_PER_UNIT && unitIndex < BYTE_UNITS.length - 1) {
		value /= BYTES_PER_UNIT;
		unitIndex += 1;
	}

	const options: Intl.NumberFormatOptions = { style: 'unit', unit: BYTE_UNITS[unitIndex], unitDisplay: 'short', maximumFractionDigits: 1 };

	return new Intl.NumberFormat(locale, options).format(value);
}
