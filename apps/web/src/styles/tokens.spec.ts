import { describe, expect, it } from 'vitest';

import { BREAKPOINTS } from '@/theme/breakpoints';

// Every sheet as text, by its path. Vitest hands a stylesheet over empty unless its config lets it
// process that file (`test.css` in vite.config.ts): the check below makes sure it did.
const SHEETS: Readonly<Record<string, string>> = import.meta.glob('../**/*.css', { query: '?raw', import: 'default', eager: true });
// The tokens are defined here; every other sheet uses them.
const TOKENS_FILE = './global/base.css';
const RAW_Z_INDEX = /z-index:\s*-?\d/;
const RAW_SHADOW_COLOR = /oklch\(0 0 0 \//;
const SPACING_PROPERTY = /^(margin|padding|gap|row-gap|column-gap|scroll-padding|scroll-margin)(-[a-z-]+)?$/;
// Properties whose every value comes from a token, apart from a few keywords.
const TOKEN_ONLY_PROPERTIES = new Set(['font-size', 'font-weight', 'line-height', 'letter-spacing', 'opacity', 'border-radius']);
// What a token-only value may still hold once its var()s are gone: 0 and 1 (opacity), a hairline
// in a calc() (radius), and keywords.
const ALLOWED_LEFTOVER = /\b0\b|\b1\b|\b1px\b/g;
const LENGTH = /\d*\.?\d+(?:rem|em|px)\b/g;
const RAW_COLOR = /#[\da-f]{3,8}\b|\b(?:rgba?|hsla?|oklch|oklab|lab|lch)\(|\b(?:white|black)\b/i;
// A percentage inside a color-mix() itself, its var()s taken out (a gradient's stops may follow it).
const MIX_PERCENT = /color-mix\([^()]*\d+%/;
const DURATION = /\d*\.?\d+m?s\b/g;
const MEDIA_WIDTH = /@media[^{]*\(max-width:\s*([\d.]+rem)\)/g;

type Declaration = {
	readonly at: string;
	readonly property: string;
	readonly value: string;
};

// The declarations of every sheet but the tokens', comments left out; a value may span lines.
function declarationsOf(sheets: Readonly<Record<string, string>>): ReadonlyArray<Declaration> {
	return Object.entries(sheets)
		.filter(([path]) => path !== TOKENS_FILE)
		.flatMap(([path, text]) => {
			const code = text.replace(/\/\*[\s\S]*?\*\//g, '');

			return Array.from(code.matchAll(/([a-z-]+)\s*:\s*([^;{}]+);/g), (match) => {
				const line = code.slice(0, match.index).split('\n').length;

				return { at: `${path}:${String(line)}`, property: match[1] ?? '', value: match[2] ?? '' };
			});
		})
		.filter((declaration) => !declaration.property.startsWith('--'));
}

// The value with its var() references taken out, nested ones included.
function withoutVars(value: string): string {
	let current = value;
	let previous = '';

	while (current !== previous) {
		previous = current;
		current = current.replace(/var\([^()]*\)/g, '');
	}

	return current;
}

function offendersOf(pattern: RegExp): ReadonlyArray<string> {
	return Object.entries(SHEETS)
		.filter(([path]) => path !== TOKENS_FILE)
		.flatMap(([path, text]) => text.split('\n').flatMap((line, index) => (pattern.test(line) ? [`${path}:${String(index + 1)}`] : [])));
}

function blockAfter(text: string, opening: string): string {
	const start = text.indexOf(opening);
	const end = text.indexOf('}', start);

	return text.slice(start + opening.length, end).trim();
}

const DECLARATIONS = declarationsOf(SHEETS);

describe('the stylesheets', () => {
	it('are all read, with their text', () => {
		expect(Object.keys(SHEETS)).toContain(TOKENS_FILE);
		expect(Object.values(SHEETS).every((text) => text.length > 0)).toBe(true);
	});

	it('stack layers by the z-index scale of base.css, never by a number of their own', () => {
		expect(offendersOf(RAW_Z_INDEX)).toEqual([]);
	});

	it('take their shadows and dark washes from the tokens of base.css', () => {
		expect(offendersOf(RAW_SHADOW_COLOR)).toEqual([]);
	});

	it('space things by the --space-* scale, with 1px as the only length of their own', () => {
		const offenders = DECLARATIONS.filter(({ property, value }) => {
			const lengths = withoutVars(value).match(LENGTH) ?? [];

			return SPACING_PROPERTY.test(property) && lengths.some((length) => length !== '1px');
		});

		expect(offenders.map(({ at, property, value }) => `${at} ${property}: ${value}`)).toEqual([]);
	});

	it('take sizes, weights, line heights, letter spacing, radii and opacity from the tokens', () => {
		const offenders = DECLARATIONS.filter(({ property, value }) => {
			const leftover = withoutVars(value).replace(ALLOWED_LEFTOVER, '');

			return TOKEN_ONLY_PROPERTIES.has(property) && /\d/.test(leftover);
		});

		expect(offenders.map(({ at, property, value }) => `${at} ${property}: ${value}`)).toEqual([]);
	});

	it('name no colour of their own, and mix colours only by the --mix-* strengths', () => {
		const offenders = DECLARATIONS.filter(({ value }) => RAW_COLOR.test(value) || MIX_PERCENT.test(withoutVars(value)));

		expect(offenders.map(({ at, property, value }) => `${at} ${property}: ${value}`)).toEqual([]);
	});

	it('time animations and transitions by the duration tokens', () => {
		const offenders = DECLARATIONS.filter(({ property, value }) => {
			const durations = withoutVars(value).match(DURATION) ?? [];

			return /^(animation|transition)/.test(property) && durations.some((duration) => duration !== '0s');
		});

		expect(offenders.map(({ at, property, value }) => `${at} ${property}: ${value}`)).toEqual([]);
	});

	it('change the layout only at the named breakpoints', () => {
		const widths = Object.values(SHEETS).flatMap((text) => Array.from(text.matchAll(MEDIA_WIDTH), (match) => match[1]));
		const named: ReadonlyArray<string> = Object.values(BREAKPOINTS);

		expect(widths.filter((width) => width === undefined || !named.includes(width))).toEqual([]);
	});

	it('give the light theme the same values whether the system or the person picked it', () => {
		const tokens = SHEETS[TOKENS_FILE] ?? '';
		const fromSystem = blockAfter(tokens, ":root:not([data-theme='dark']) {");
		const picked = blockAfter(tokens, ":root[data-theme='light'] {");

		expect(fromSystem.length).toBeGreaterThan(0);
		expect(fromSystem.replace(/\s+/g, ' ')).toBe(picked.replace(/\s+/g, ' '));
	});
});
