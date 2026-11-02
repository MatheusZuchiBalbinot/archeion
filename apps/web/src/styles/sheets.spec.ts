import { describe, expect, it } from 'vitest';

// Every stylesheet of the app and every source file, as text, by path from this folder.
const SHEETS: Readonly<Record<string, string>> = import.meta.glob('../**/*.css', { query: '?raw', import: 'default', eager: true });
const SOURCES: Readonly<Record<string, string>> = import.meta.glob(['../**/*.{ts,tsx}', '!../**/*.spec.{ts,tsx}'], {
	query: '?raw',
	import: 'default',
	eager: true,
});
const GLOBAL_SHEET = './global.css';
const SHEET_IMPORT = /^@import '([^']+)';$/gm;
const CSS_IMPORT = /^import '([^']+\.css)';$/gm;
// The entry point imports the cascade; pdf.js brings the viewer's own sheet, loaded with it.
const ALLOWED_CSS_IMPORTS: ReadonlyArray<string> = ['@/styles/global.css', 'pdfjs-dist/web/pdf_viewer.css'];

describe('the stylesheets', () => {
	it('are each imported by global.css, once', () => {
		const imported = Array.from((SHEETS[GLOBAL_SHEET] ?? '').matchAll(SHEET_IMPORT), (match) => match[1] ?? '');
		const sheets = Object.keys(SHEETS).filter((path) => path !== GLOBAL_SHEET);

		expect(imported.toSorted()).toEqual(sheets.toSorted());
	});

	it('are never imported by a component, which would let the build reorder the cascade', () => {
		const imports = Object.values(SOURCES).flatMap((text) => Array.from(text.matchAll(CSS_IMPORT), (match) => match[1] ?? ''));

		expect(imports.filter((path) => !ALLOWED_CSS_IMPORTS.includes(path))).toEqual([]);
	});
});
