import { describe, expect, it } from 'vitest';

// Every sheet as text, by its path: Vite reads them at build time, so the test needs no file system.
const SHEETS: Readonly<Record<string, string>> = import.meta.glob('./*.css', { query: '?raw', import: 'default', eager: true });
// The tokens are defined here; every other sheet uses them.
const TOKENS_FILE = './base.css';
const RAW_Z_INDEX = /z-index:\s*-?\d/;
const RAW_SHADOW_COLOR = /oklch\(0 0 0 \//;

function offendersOf(pattern: RegExp): ReadonlyArray<string> {
	return Object.entries(SHEETS)
		.filter(([path]) => path !== TOKENS_FILE)
		.flatMap(([path, text]) => text.split('\n').flatMap((line, index) => (pattern.test(line) ? [`${path}:${String(index + 1)}`] : [])));
}

describe('the stylesheets', () => {
	it('are all read', () => {
		expect(Object.keys(SHEETS)).toContain(TOKENS_FILE);
	});

	it('stack layers by the z-index scale of base.css, never by a number of their own', () => {
		expect(offendersOf(RAW_Z_INDEX)).toEqual([]);
	});

	it('take their shadows and dark washes from the tokens of base.css', () => {
		expect(offendersOf(RAW_SHADOW_COLOR)).toEqual([]);
	});
});
