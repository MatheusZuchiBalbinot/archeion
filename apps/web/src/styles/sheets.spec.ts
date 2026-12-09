import { describe, expect, it } from 'vitest';

// Every stylesheet of the app and every source file, as text, by path from this folder.
const SHEETS: Readonly<Record<string, string>> = import.meta.glob('../**/*.css', {
	query: '?raw',
	import: 'default',
	eager: true,
});
const SOURCES: Readonly<Record<string, string>> = import.meta.glob(['../**/*.{ts,tsx}', '!../**/*.spec.{ts,tsx}'], {
	query: '?raw',
	import: 'default',
	eager: true,
});
const GLOBAL_SHEET = './global.css';
const SHEET_IMPORT = /^@import '([^']+)';$/gm;
const CSS_IMPORT = /^import (?:\w+ from )?'([^']+\.css)';$/gm;
const MODULE = /\.module\.css$/;
// A component's own module is named after it, in PascalCase; a shared one, in camelCase.
const COMPONENT_MODULE = /\/[A-Z][\w]*\.module\.css$/;
// The entry point imports the shared sheets; pdf.js brings the viewer's own sheet, loaded with it.
const ALLOWED_PLAIN_IMPORTS: ReadonlyArray<string> = ['@/styles/global.css', 'pdfjs-dist/web/pdf_viewer.css'];

function folderOf(path: string): string {
	return path.slice(0, path.lastIndexOf('/'));
}

describe('the stylesheets', () => {
	it('that are shared are each imported by global.css, once', () => {
		const imported = Array.from((SHEETS[GLOBAL_SHEET] ?? '').matchAll(SHEET_IMPORT), (match) => match[1] ?? '');
		const shared = Object.keys(SHEETS).filter((path) => path !== GLOBAL_SHEET && !MODULE.test(path));

		expect(imported.toSorted()).toEqual(shared.toSorted());
	});

	it('of a component are modules, imported only by a file of its own folder', () => {
		const ownModules = Object.keys(SHEETS).filter((path) => COMPONENT_MODULE.test(path));
		const unimported = ownModules.filter((sheet) => {
			const name = sheet.slice(sheet.lastIndexOf('/') + 1);

			return !Object.entries(SOURCES).some(
				([path, text]) => folderOf(path) === folderOf(sheet) && text.includes(`'./${name}'`),
			);
		});

		expect(unimported).toEqual([]);
	});

	it('shared by several components are modules some file imports', () => {
		const shared = Object.keys(SHEETS).filter((path) => MODULE.test(path) && !COMPONENT_MODULE.test(path));
		const unimported = shared.filter((sheet) => {
			const name = sheet.slice(sheet.lastIndexOf('/') + 1);

			return !Object.values(SOURCES).some((text) => text.includes(`/${name}'`));
		});

		expect(unimported).toEqual([]);
	});

	it('that are shared are never imported by a component, which would let the build reorder them', () => {
		const imports = Object.values(SOURCES).flatMap((text) =>
			Array.from(text.matchAll(CSS_IMPORT), (match) => match[1] ?? ''),
		);

		expect(imports.filter((path) => !MODULE.test(path) && !ALLOWED_PLAIN_IMPORTS.includes(path))).toEqual([]);
	});
});
