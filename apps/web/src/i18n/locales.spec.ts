import { describe, expect, it } from 'vitest';

import { LOCALES, SUPPORTED_LANGUAGES } from './i18n';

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
