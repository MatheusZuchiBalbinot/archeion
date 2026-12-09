import { CENTS_PER_UNIT } from '@archeion/shared';

import { dateTimeFormat, numberFormat } from '@/lib/format/locale';

// An amount in cents as people read it: in its currency when the document says which, else as a number.
export function formatAmount(amountCents: number, currency: string | null, locale: string): string {
	const units = amountCents / CENTS_PER_UNIT;

	if (currency === null) {
		return numberFormat(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(units);
	}

	return numberFormat(locale, { style: 'currency', currency }).format(units);
}

// A calendar day ("2026-10-05") in the person's way, without moving it across time zones.
export function formatCalendarDate(day: string, locale: string): string {
	return dateTimeFormat(locale, { dateStyle: 'medium', timeZone: 'UTC' }).format(new Date(`${day}T00:00:00Z`));
}

// What the person types in units ("512,34" or "512.34"), in cents; null for nothing or not a number.
export function centsOf(typed: string): number | null {
	const normalized = typed.trim().replace(',', '.');

	if (normalized === '') {
		return null;
	}

	const units = Number(normalized);

	return Number.isFinite(units) && units >= 0 ? Math.round(units * CENTS_PER_UNIT) : null;
}
