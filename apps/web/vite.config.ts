import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import type { HtmlTagDescriptor, Plugin } from 'vite';
import { defineConfig } from 'vitest/config';

import { refuseMissingFile } from './src/missingFiles.ts';
import { LOCAL_STORAGE_ORIGIN, securityHeaders } from './src/securityHeaders.ts';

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
// The rest of what the first page runs, in one chunk: the modules of the features its own code
// imports, which the bundler cut into a chunk each (22 preloads before the page could draw) because
// a page loaded on demand also imports them. Every page loads them anyway, so they cost one request.
const FIRST_SCREEN_CHUNK = 'first-screen';
const FIRST_SCREEN_CANDIDATE = /[\\/]src[\\/]/;
const FIRST_SCREEN_CHUNK_PRIORITY = 3;
const APP_ENTRY = fileURLToPath(new URL('./index.html', import.meta.url));
// The pages go out with the app's security headers in development too, so the browser tests run under them.
const DEV_HEADERS = securityHeaders({ storageOrigin: LOCAL_STORAGE_ORIGIN, isDevelopment: true, isHttps: false });
// The text font, in the only subset the app's own words use. The stylesheet that names it comes with
// the JavaScript, so the browser would find it late; the page asks for it up front instead.
const TEXT_FONT_FILE = 'plus-jakarta-sans-latin-wght-normal';
// Where the files' signed links point: the storage locally, the files' CloudFront in production (the
// deploy builds with ARCHEION_FILES_ORIGIN set). The thumbnails connect to it as they appear.
const FILES_ORIGIN = process.env['ARCHEION_FILES_ORIGIN'] ?? LOCAL_STORAGE_ORIGIN;
const PREVIEW_HEADERS = securityHeaders({ storageOrigin: LOCAL_STORAGE_ORIGIN, isDevelopment: false, isHttps: false });

type GraphModule = { readonly id: string; readonly importedIds: ReadonlyArray<string> };
type ChunkingGraph = { getModuleInfo(moduleId: string): GraphModule | null };

// Computed once per chunking pass, which hands out the same module objects throughout.
const firstScreenModules = new WeakMap<GraphModule, ReadonlySet<string>>();

export default defineConfig({
	plugins: [react(), preloadTextFont(), missingFilesNotFound()],
	define: { 'import.meta.env.VITE_FILES_ORIGIN': JSON.stringify(FILES_ORIGIN) },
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
						{ name: firstScreenChunkOf, test: FIRST_SCREEN_CANDIDATE, priority: FIRST_SCREEN_CHUNK_PRIORITY },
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
		// default 5 s cut such a test short. Each query still waits 10 s at most (setup.ts). The root's
		// `pnpm test` runs both suites at once with half the cores each (`--maxWorkers=50%`): each with
		// every core left them waiting their turn, and pages past those waits.
		testTimeout: TEST_TIMEOUT_MS,
		// Only the stylesheets read as text, by the tests that guard them. A component's own module is
		// left out: jsdom would apply it without its media queries and hide what a test looks for.
		css: { include: [/\.css\?.*raw/] },
		// Only with --coverage (the CI's run): a few points under what the suite reaches, so a drop
		// fails the build and the noise of a refactor does not.
		coverage: {
			include: ['src/**'],
			exclude: ['src/test/**'],
			reporter: ['text-summary', 'json-summary'],
			thresholds: { statements: 86, branches: 77, functions: 85, lines: 86 },
		},
	},
});

// The first-screen chunk takes a module only if the page's entry reaches it through static imports.
function firstScreenChunkOf(moduleId: string, graph: ChunkingGraph): string | null {
	const entry = graph.getModuleInfo(APP_ENTRY);

	if (entry === null) {
		return null;
	}

	const modules = firstScreenModules.get(entry) ?? staticImportsOf(entry, graph);

	firstScreenModules.set(entry, modules);

	return modules.has(moduleId) ? FIRST_SCREEN_CHUNK : null;
}

function staticImportsOf(entry: GraphModule, graph: ChunkingGraph): ReadonlySet<string> {
	const reached = new Set<string>();
	const pending = [entry.id];

	for (let moduleId = pending.pop(); moduleId !== undefined; moduleId = pending.pop()) {
		if (!reached.has(moduleId)) {
			reached.add(moduleId);
			pending.push(...(graph.getModuleInfo(moduleId)?.importedIds ?? []));
		}
	}

	return reached;
}

// Adds to the built page the preload of the text font, under the name the build gave it.
function preloadTextFont(): Plugin {
	return {
		name: 'archeion-preload-text-font',
		apply: 'build',
		transformIndexHtml: {
			order: 'post',
			handler(_html, context) {
				const font = Object.keys(context.bundle ?? {}).find((fileName) => fileName.includes(TEXT_FONT_FILE));

				if (font === undefined) {
					return [];
				}

				const textFont: HtmlTagDescriptor = {
					tag: 'link',
					attrs: { rel: 'preload', href: `/${font}`, as: 'font', type: 'font/woff2', crossorigin: '' },
					injectTo: 'head',
				};

				return [textFont];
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
