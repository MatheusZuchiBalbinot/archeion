import i18n, { type InitOptions } from 'i18next';
import { initReactI18next } from 'react-i18next';

import { STORAGE_KEYS } from '@/app/storageKeys';

import en from './locales/en.json';
import ptBR from './locales/pt-BR.json';

export type Language = (typeof SUPPORTED_LANGUAGES)[number];

export const SUPPORTED_LANGUAGES = ['pt-BR', 'en'] as const;

export const LOCALES: Readonly<Record<Language, typeof ptBR>> = { 'pt-BR': ptBR, en };

const DEFAULT_LANGUAGE: Language = 'pt-BR';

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

export function isLanguage(value: unknown): value is Language {
	return SUPPORTED_LANGUAGES.some((language) => language === value);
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
	try {
		const storedValue = localStorage.getItem(STORAGE_KEYS.language);

		return isLanguage(storedValue) ? storedValue : null;
	} catch {
		// Storage can be blocked (private window, site data disabled); the browser language is a safe fallback.
		return null;
	}
}

function storeLanguage(language: Language): void {
	try {
		localStorage.setItem(STORAGE_KEYS.language, language);
	} catch {
		// Same as above: without storage the choice only lasts until the page reloads.
	}
}

function syncDocumentLanguage(language: string): void {
	document.documentElement.lang = language;
}
