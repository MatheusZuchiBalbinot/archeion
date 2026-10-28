import { cleanup } from '@testing-library/react';
import { afterEach, beforeAll } from 'vitest';

import { changeLanguage, initI18n } from '@/i18n/i18n';

beforeAll(async () => {
	await initI18n();
});

// Every test starts in pt-BR with empty storage, whatever the previous one switched to.
afterEach(async () => {
	cleanup();
	await changeLanguage('pt-BR');
	localStorage.clear();
});
