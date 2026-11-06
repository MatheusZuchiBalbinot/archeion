import type { i18n as I18n } from 'i18next';

// Formatters are costly to build and every list asks for the same few: one per locale and style.
// The keys come from the app's languages and the styles written in its code, so the cache stays small.
const dateTimeFormats = new Map<string, Intl.DateTimeFormat>();

/**
 * The language the page is shown in, for number, size and date formats.
 */
export function localeOf(i18n: Pick<I18n, 'resolvedLanguage' | 'language'>): string {
	return i18n.resolvedLanguage ?? i18n.language;
}

/**
 * A date and time format for the locale, built once per locale and style.
 */
export function dateTimeFormat(locale: string, options: Intl.DateTimeFormatOptions): Intl.DateTimeFormat {
	const key = `${locale}|${JSON.stringify(options)}`;
	const cached = dateTimeFormats.get(key);

	if (cached !== undefined) {
		return cached;
	}

	const created = new Intl.DateTimeFormat(locale, options);

	dateTimeFormats.set(key, created);

	return created;
}
