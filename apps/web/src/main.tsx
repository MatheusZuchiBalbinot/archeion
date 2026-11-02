// Every sheet, in the cascade's order: the shared ones and each component's own.
import '@/styles/global.css';

import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';

import App from '@/app/App';
import { initI18n } from '@/i18n/i18n';
import { applyDensity, readStoredDensity } from '@/theme/density';
import { applyTheme, readStoredTheme } from '@/theme/theme';

import '@fontsource-variable/plus-jakarta-sans';
import '@fontsource-variable/geist-mono';

const rootElement = document.getElementById('root');

if (rootElement === null) {
	throw new Error('Missing the #root element in index.html');
}

// The first paint waits a moment for the text font: with `font-display: swap` the page would show in
// a fallback face and then reflow every line when Plus Jakarta arrives. A slow network does not hold
// the page longer than this; it then swaps as before.
const FONT_WAIT_MS = 400;
const TEXT_FONT = "1rem 'Plus Jakarta Sans Variable'";

applyTheme(readStoredTheme());
applyDensity(readStoredDensity());
await Promise.all([initI18n(), waitForTextFont()]);

createRoot(rootElement).render(
	<StrictMode>
		<App />
	</StrictMode>,
);

async function waitForTextFont(): Promise<void> {
	const timeout = new Promise<void>((resolve) => {
		setTimeout(resolve, FONT_WAIT_MS);
	});
	// A font that fails to load is not an error worth stopping the app for: the fallback stays.
	const fontLoad = document.fonts.load(TEXT_FONT).then(
		() => undefined,
		() => undefined,
	);

	await Promise.race([fontLoad, timeout]);
}
