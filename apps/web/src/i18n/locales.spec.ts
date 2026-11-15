import { describe, expect, it } from 'vitest';

import en from './locales/en.json';
import ptBR from './locales/pt-BR.json';
import { SUPPORTED_LANGUAGES } from './i18n';

const LOCALES = { 'pt-BR': ptBR, en };
// An English word the Portuguese texts once used for the person's space: they say "seus arquivos".
const ANGLICISM = /\bdrive\b/i;

describe('locale files', () => {
	const referenceKeys = collectKeys(LOCALES['pt-BR']);

	it.each(SUPPORTED_LANGUAGES)('%s has exactly the keys of pt-BR', (language) => {
		expect(collectKeys(LOCALES[language])).toEqual(referenceKeys);
	});

	it('pt-BR calls the person’s space by Portuguese words', () => {
		expect(collectTexts(ptBR).filter((text) => ANGLICISM.test(text))).toEqual([]);
	});

	it('names the menu item that opens the activity page after that page', () => {
		expect(ptBR.folders.audit.toLowerCase()).toContain(ptBR.activityPage.title.toLowerCase());
		expect(en.folders.audit.toLowerCase()).toContain(en.activityPage.title.toLowerCase());
	});
});

function collectKeys(tree: object, prefix = ''): string[] {
	return Object.entries(tree).flatMap(([key, value]: [string, unknown]) => {
		const path = `${prefix}${key}`;

		if (typeof value === 'object' && value !== null) {
			return collectKeys(value, `${path}.`);
		}

		return [path];
	});
}

function collectTexts(tree: object): string[] {
	return Object.values(tree).flatMap((value: unknown) => {
		if (typeof value === 'object' && value !== null) {
			return collectTexts(value);
		}

		return typeof value === 'string' ? [value] : [];
	});
}
