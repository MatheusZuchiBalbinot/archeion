import { BYTES_PER_UNIT } from '@archeion/shared';

import { numberFormat } from './locale';

// The SI symbols, the same in every language the app speaks ("87,3 MB", "87.3 MB"): written next to
// one plain number format instead of a unit format per size, since each format built costs the first
// page that shows a size (four of them were ~35 ms of a phone's start).
const UNIT_SYMBOLS = ['kB', 'MB', 'GB'] as const;
const DECIMAL: Intl.NumberFormatOptions = { maximumFractionDigits: 1 };
// Bytes alone keep the language's own unit, which is not a symbol ("22 bytes", "22 byte").
const BYTES: Intl.NumberFormatOptions = { style: 'unit', unit: 'byte', unitDisplay: 'short' };

/**
 * A file size for people, in the given language: "87,3 MB", "1.5 kB".
 */
export function formatBytes(bytes: number, locale: string): string {
	if (bytes < BYTES_PER_UNIT) {
		return numberFormat(locale, BYTES).format(bytes);
	}

	let value = bytes / BYTES_PER_UNIT;
	let unitIndex = 0;

	while (value >= BYTES_PER_UNIT && unitIndex < UNIT_SYMBOLS.length - 1) {
		value /= BYTES_PER_UNIT;
		unitIndex += 1;
	}

	return `${numberFormat(locale, DECIMAL).format(value)} ${UNIT_SYMBOLS[unitIndex] ?? ''}`;
}
