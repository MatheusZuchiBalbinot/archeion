import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';

import App from '@/app/App';
import { initI18n } from '@/i18n/i18n';

import '@/styles/global.css';

const rootElement = document.getElementById('root');

if (rootElement === null) {
	throw new Error('Missing the #root element in index.html');
}

await initI18n();

createRoot(rootElement).render(
	<StrictMode>
		<App />
	</StrictMode>,
);
