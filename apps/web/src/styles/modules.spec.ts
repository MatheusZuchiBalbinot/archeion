import { describe, expect, it } from 'vitest';

// The CSS Modules and the source files, as text, by path from this folder.
// Keyed from `src/` up (`../styles/…` too), however the glob writes the paths of this folder.
const MODULES: Readonly<Record<string, string>> = Object.fromEntries(
	Object.entries(import.meta.glob<string>('../**/*.module.css', { query: '?raw', import: 'default', eager: true })).map(
		([path, text]) => [path.startsWith('./') ? `../styles/${path.slice(2)}` : path, text],
	),
);
const SOURCES: Readonly<Record<string, string>> = import.meta.glob(['../**/*.{ts,tsx}', '!../**/*.spec.{ts,tsx}'], {
	query: '?raw',
	import: 'default',
	eager: true,
});
const MODULE_IMPORT = /^import (\w+) from '([^']+\.module\.css)';$/gm;
const COMMENT = /\/\*[\s\S]*?\*\//g;
const GLOBAL_PART = /:global\([^)]*\)/g;
const CLASS = /\.([a-z][\w-]*)/g;

type Use = { readonly source: string; readonly sheet: string; readonly key: string };

// A module's key in MODULES (a path from this folder), from where a source imports it.
function sheetPath(source: string, specifier: string): string {
	if (specifier.startsWith('@/')) {
		return `../${specifier.slice(2)}`;
	}

	const parts = source.split('/').slice(0, -1);

	for (const part of specifier.split('/')) {
		if (part === '..') {
			parts.pop();
		} else if (part !== '.') {
			parts.push(part);
		}
	}

	return parts.join('/');
}

// The keys a module gives its importers: its own classes, in camelCase.
function keysOf(sheet: string): ReadonlySet<string> {
	const selectors = Array.from(sheet.replace(COMMENT, '').matchAll(/([^{}]+)\{/g), (match) => match[1] ?? '');
	const classes = selectors
		.filter((selector) => !selector.trim().startsWith('@'))
		.flatMap((selector) => Array.from(selector.replace(GLOBAL_PART, '').matchAll(CLASS), (match) => match[1] ?? ''));

	return new Set(classes.map((name) => name.replace(/-([a-z0-9])/g, (_, letter: string) => letter.toUpperCase())));
}

function usesOfModules(): ReadonlyArray<Use> {
	return Object.entries(SOURCES).flatMap(([source, text]) =>
		Array.from(text.matchAll(MODULE_IMPORT)).flatMap((match) => {
			const [, name = '', specifier = ''] = match;
			const sheet = sheetPath(source, specifier);

			return Array.from(text.matchAll(new RegExp(`\\b${name}\\.(\\w+)`, 'g')), (use) => ({
				source,
				sheet,
				key: use[1] ?? '',
			}));
		}),
	);
}

describe('the CSS Modules', () => {
	const uses = usesOfModules();

	it('have every class a component asks for', () => {
		const missing = uses.filter(({ sheet, key }) => !keysOf(MODULES[sheet] ?? '').has(key));

		expect(missing.map(({ source, key }) => `${source}: ${key}`)).toEqual([]);
	});

	it('have no class that nothing uses', () => {
		const unused = Object.entries(MODULES).flatMap(([sheet, text]) =>
			Array.from(keysOf(text))
				.filter((key) => !uses.some((use) => use.sheet === sheet && use.key === key))
				.map((key) => `${sheet}: ${key}`),
		);

		expect(unused).toEqual([]);
	});
});
