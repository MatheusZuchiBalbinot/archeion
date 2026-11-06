import i18n, { type InitOptions } from 'i18next';
import { initReactI18next } from 'react-i18next';

import { summaryLanguageSchema } from '@archeion/shared';

import { DEFAULT_LANGUAGE, STORAGE_KEYS } from '@/constants/archeion';
import { readPreference, writePreference } from '@/lib/preferenceStorage';

import en from './locales/en.json';
import ptBR from './locales/pt-BR.json';

export type Language = (typeof SUPPORTED_LANGUAGES)[number];

// The languages the app speaks, the same the API writes summaries in.
export const SUPPORTED_LANGUAGES = summaryLanguageSchema.options;

export const LOCALES: Readonly<Record<Language, typeof ptBR>> = { 'pt-BR': ptBR, en };

// A browser tag like `en-GB` or `pt-PT` maps to the closest supported language by its first subtag.
const LANGUAGE_BY_PRIMARY_SUBTAG: Readonly<Record<string, Language>> = { pt: 'pt-BR', en: 'en' };

/**
 * Starts i18next in the stored language, else the browser's, and keeps `<html lang>` in sync.
 */
export async function initI18n(): Promise<void> {
	const language = detectLanguage();
	const resources = { 'pt-BR': { translation: LOCALES['pt-BR'] }, en: { translation: LOCALES.en } };
	const options: InitOptions = { resources, lng: language, fallbackLng: DEFAULT_LANGUAGE, interpolation: { escapeValue: false } };

	i18n.on('languageChanged', syncDocumentLanguage);
	await i18n.use(initReactI18next).init(options);
}

/**
 * Switches the language and remembers the choice in this browser.
 */
export async function changeLanguage(language: Language): Promise<void> {
	storeLanguage(language);
	await i18n.changeLanguage(language);
}

/**
 * The supported language i18next resolved to, or the default before it has resolved one.
 */
export function toLanguage(value: string | undefined): Language {
	if (isLanguage(value)) {
		return value;
	}

	return DEFAULT_LANGUAGE;
}

function detectLanguage(): Language {
	const storedLanguage = readStoredLanguage();

	if (storedLanguage !== null) {
		return storedLanguage;
	}

	return matchBrowserLanguage() ?? DEFAULT_LANGUAGE;
}

function matchBrowserLanguage(): Language | null {
	for (const tag of navigator.languages) {
		const primarySubtag = tag.toLowerCase().split('-')[0] ?? '';
		const language = LANGUAGE_BY_PRIMARY_SUBTAG[primarySubtag];

		if (language !== undefined) {
			return language;
		}
	}

	return null;
}

function readStoredLanguage(): Language | null {
	const storedValue = readPreference(STORAGE_KEYS.language);

	return isLanguage(storedValue) ? storedValue : null;
}

function storeLanguage(language: Language): void {
	writePreference(STORAGE_KEYS.language, language);
}

function syncDocumentLanguage(language: string): void {
	document.documentElement.lang = language;
}

function isLanguage(value: unknown): value is Language {
	return SUPPORTED_LANGUAGES.some((language) => language === value);
}
