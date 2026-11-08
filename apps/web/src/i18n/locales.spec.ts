import { describe, expect, it } from 'vitest';

import en from './locales/en.json';
import ptBR from './locales/pt-BR.json';
import { SUPPORTED_LANGUAGES } from './i18n';

const LOCALES = { 'pt-BR': ptBR, en };

describe('locale files', () => {
	const referenceKeys = collectKeys(LOCALES['pt-BR']);

	it.each(SUPPORTED_LANGUAGES)('%s has exactly the keys of pt-BR', (language) => {
		expect(collectKeys(LOCALES[language])).toEqual(referenceKeys);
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
