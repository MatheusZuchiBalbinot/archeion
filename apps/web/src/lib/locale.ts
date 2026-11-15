import type { i18n as I18n } from 'i18next';

type FormatCache<TOptions extends object, TFormat> = {
	// The usual case, options written once as a constant: no key to build on every call.
	readonly byOptions: WeakMap<TOptions, Map<string, TFormat>>;
	// Options built in place on each call: kept by their text.
	readonly byText: Map<string, TFormat>;
};

// Formatters are costly to build (each one loads the locale's data) and every list asks for the same
// few, once per row: one per locale and style. The keys come from the app's languages and the styles
// written in its code, so the caches stay small.
const dateTimeFormats = createFormatCache<Intl.DateTimeFormatOptions, Intl.DateTimeFormat>();
const numberFormats = createFormatCache<Intl.NumberFormatOptions, Intl.NumberFormat>();
const relativeTimeFormats = createFormatCache<Intl.RelativeTimeFormatOptions, Intl.RelativeTimeFormat>();

/**
 * The language the page is shown in, for number, size and date formats.
 */
export function localeOf(i18n: Pick<I18n, 'resolvedLanguage' | 'language'>): string {
	return i18n.resolvedLanguage ?? i18n.language;
}

/**
 * Loads the locale's number and date data into the browser's Intl. Whichever number, date or
 * relative time format a page builds first pays for that load (~40 ms of a slow phone); every later
 * one, of any kind and style, takes a few milliseconds.
 */
export function loadLocaleData(locale: string): void {
	numberFormat(locale, {});
}

/**
 * A date and time format for the locale, built once per locale and style.
 */
export function dateTimeFormat(locale: string, options: Intl.DateTimeFormatOptions): Intl.DateTimeFormat {
	return cachedFormat(dateTimeFormats, locale, options, () => new Intl.DateTimeFormat(locale, options));
}

/**
 * A number format for the locale, built once per locale and style.
 */
export function numberFormat(locale: string, options: Intl.NumberFormatOptions): Intl.NumberFormat {
	return cachedFormat(numberFormats, locale, options, () => new Intl.NumberFormat(locale, options));
}

/**
 * A relative time format ("2 minutes ago") for the locale, built once per locale and style.
 */
export function relativeTimeFormat(locale: string, options: Intl.RelativeTimeFormatOptions): Intl.RelativeTimeFormat {
	return cachedFormat(relativeTimeFormats, locale, options, () => new Intl.RelativeTimeFormat(locale, options));
}

function createFormatCache<TOptions extends object, TFormat>(): FormatCache<TOptions, TFormat> {
	return { byOptions: new WeakMap(), byText: new Map() };
}

function cachedFormat<TOptions extends object, TFormat>(
	cache: FormatCache<TOptions, TFormat>,
	locale: string,
	options: TOptions,
	build: () => TFormat,
): TFormat {
	const byLocale = cache.byOptions.get(options);
	const known = byLocale?.get(locale);

	if (known !== undefined) {
		return known;
	}

	const textKey = `${locale}|${JSON.stringify(options)}`;
	const format = cache.byText.get(textKey) ?? build();

	cache.byText.set(textKey, format);
	cache.byOptions.set(options, (byLocale ?? new Map<string, TFormat>()).set(locale, format));

	return format;
}
