// Every sheet, in the cascade's order: the shared ones and each component's own.
import '@/styles/global.css';

import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';

import App from '@/app/App';
import { initI18n } from '@/i18n/i18n';
import { applyTheme, readStoredTheme } from '@/theme/theme';

import '@fontsource-variable/plus-jakarta-sans';
import '@fontsource-variable/geist-mono';

const rootElement = document.getElementById('root');

if (rootElement === null) {
	throw new Error('Missing the #root element in index.html');
}

applyTheme(readStoredTheme());
await initI18n();

createRoot(rootElement).render(
	<StrictMode>
		<App />
	</StrictMode>,
);
