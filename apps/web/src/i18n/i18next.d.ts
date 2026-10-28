import 'i18next';

import type ptBR from './locales/pt-BR.json';

// pt-BR is the reference locale: every `t()` key is checked against it.
declare module 'i18next' {
	interface CustomTypeOptions {
		resources: { translation: typeof ptBR };
	}
}
