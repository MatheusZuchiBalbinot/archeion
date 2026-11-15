import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import type { HtmlTagDescriptor, Plugin } from 'vite';
import { defineConfig } from 'vitest/config';

import { refuseMissingFile } from './src/missingFiles';
import { LOCAL_STORAGE_ORIGIN, securityHeaders } from './src/securityHeaders';

// `pnpm dev` at the root starts the API here; the proxy keeps app and API on one origin, as in production.
const API_DEV_SERVER = 'http://127.0.0.1:3000';
const sourceDir = fileURLToPath(new URL('./src', import.meta.url));
const TEST_TIMEOUT_MS = 15_000;
const BASE_CHUNK = /[\\/]node_modules[\\/](react|react-dom|scheduler)[\\/]|[\\/]src[\\/]styles[\\/]global\.css/;
// Above the bundler's default groups, so these modules land in this chunk and no other.
const BASE_CHUNK_PRIORITY = 10;
// The libraries the first screen of every page runs, in one chunk: left to the bundler, each module
// they share becomes a chunk of its own (62 of the 72 the first page asked were under 1 KB).
const VENDOR_CHUNK =
	/[\\/]node_modules[\\/](react-router|zod|i18next|react-i18next|@tanstack|lucide-react|html-parse-stringify|void-elements|cookie|set-cookie-parser)[\\/]/;
const VENDOR_CHUNK_PRIORITY = 5;
// The app's own shared building blocks, when two chunks or more use them. The features stay apart,
// so a page loaded on demand never brings another page's code to the first one.
const APP_CHUNK = /[\\/]src[\\/](components|hooks|lib|api|constants|theme|app|domain)[\\/]/;
const APP_CHUNK_PRIORITY = 4;
const APP_CHUNK_MIN_SHARE = 2;
// The pages go out with the app's security headers in development too, so the browser tests run under them.
const DEV_HEADERS = securityHeaders({ storageOrigin: LOCAL_STORAGE_ORIGIN, isDevelopment: true, isHttps: false });
// The text font, in the only subset the app's own words use. The stylesheet that names it comes with
// the JavaScript, so the browser would find it late; the page asks for it up front instead.
const TEXT_FONT_FILE = 'plus-jakarta-sans-latin-wght-normal';
// Where the files' signed links point: the storage locally, the files' CloudFront in production (the
// deploy builds with ARCHEION_FILES_ORIGIN set). Connecting early spares the first image a round trip.
const FILES_ORIGIN = process.env['ARCHEION_FILES_ORIGIN'] ?? LOCAL_STORAGE_ORIGIN;
const PREVIEW_HEADERS = securityHeaders({ storageOrigin: LOCAL_STORAGE_ORIGIN, isDevelopment: false, isHttps: false });

export default defineConfig({
	plugins: [react(), preloadCriticalOrigins(), missingFilesNotFound()],
	build: {
		rolldownOptions: {
			output: {
				// The shared sheets travel with React, in a chunk every other chunk depends on: the build
				// loads a chunk's sheets after those of the chunks it depends on, so the shared sheets
				// always come before a component's own module, as the cascade needs.
				codeSplitting: {
					groups: [
						{ name: 'base', test: BASE_CHUNK, priority: BASE_CHUNK_PRIORITY },
						{ name: 'vendor', test: VENDOR_CHUNK, priority: VENDOR_CHUNK_PRIORITY },
						{ name: 'app', test: APP_CHUNK, priority: APP_CHUNK_PRIORITY, minShareCount: APP_CHUNK_MIN_SHARE },
					],
				},
			},
		},
	},
	// A module's classes are written in kebab-case in CSS and read in camelCase in TypeScript.
	css: { modules: { localsConvention: 'camelCaseOnly' } },
	resolve: { alias: { '@': sourceDir } },
	server: { proxy: { '/api': API_DEV_SERVER }, headers: DEV_HEADERS },
	preview: { proxy: { '/api': API_DEV_SERVER }, headers: PREVIEW_HEADERS },
	test: {
		environment: 'jsdom',
		setupFiles: ['./src/test/setup.ts'],
		restoreMocks: true,
		unstubGlobals: true,
		// A test that opens a page loaded on demand transforms that page's packages (hundreds of small
		// modules for the previews) inside its own time on a cold run, beside the API's suites: the
		// default 5 s cut such a test short. Each query still waits 5 s at most (setup.ts).
		testTimeout: TEST_TIMEOUT_MS,
		// Only the stylesheets read as text, by the tests that guard them. A component's own module is
		// left out: jsdom would apply it without its media queries and hide what a test looks for.
		css: { include: [/\.css\?.*raw/] },
	},
});

// Adds to the built page the preload of the text font, under the name the build gave it, and the
// connection to the files' origin.
function preloadCriticalOrigins(): Plugin {
	return {
		name: 'archeion-preload-critical',
		apply: 'build',
		transformIndexHtml: {
			order: 'post',
			handler(_html, context) {
				const font = Object.keys(context.bundle ?? {}).find((fileName) => fileName.includes(TEXT_FONT_FILE));
				const filesOrigin: HtmlTagDescriptor = { tag: 'link', attrs: { rel: 'preconnect', href: FILES_ORIGIN }, injectTo: 'head' };

				if (font === undefined) {
					return [filesOrigin];
				}

				const textFont: HtmlTagDescriptor = {
					tag: 'link',
					attrs: { rel: 'preload', href: `/${font}`, as: 'font', type: 'font/woff2', crossorigin: '' },
					injectTo: 'head',
				};

				return [textFont, filesOrigin];
			},
		},
	};
}

// A file the server does not have is a 404, not the app's page: answered with index.html, a missing
// robots.txt, llms.txt or /.well-known manifest reads to crawlers and agents as a file full of HTML.
// Runs after the files the server does have, before its fallback to the page.
function missingFilesNotFound(): Plugin {
	return {
		name: 'archeion-missing-files-not-found',
		configureServer: (server) => () => void server.middlewares.use(refuseMissingFile),
		configurePreviewServer: (server) => () => void server.middlewares.use(refuseMissingFile),
	};
}
