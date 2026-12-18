import { BYTES_PER_UNIT } from '@archeion/shared';

import { numberFormat } from './locale';

// The same in every language ("87,3 MB", "87.3 MB"), next to one plain number format: each unit format built costs the
// first page that shows a size (four were ~35 ms of a phone's start).
const UNIT_SYMBOLS = ['kB', 'MB', 'GB'] as const;
const DECIMAL: Intl.NumberFormatOptions = { maximumFractionDigits: 1 };
// Bytes alone keep the language's own word. The long form: the short one is "22 byte" in English.
const BYTES: Intl.NumberFormatOptions = { style: 'unit', unit: 'byte', unitDisplay: 'long' };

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
