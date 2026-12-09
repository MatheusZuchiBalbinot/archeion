import { describe, expect, it } from 'vitest';

import { contrastRatio, parseOklch } from '@/test/contrast';

// The tokens' sheet as text (see tokens.spec.ts for why Vitest needs its config to read it).
const TOKENS: string =
	Object.values(import.meta.glob('./global/base.css', { query: '?raw', import: 'default', eager: true }))[0] ?? '';
const TEXT_RATIO = 4.5;
// Borders of controls, icons and the focus ring (WCAG 1.4.11).
const UI_RATIO = 3;

type Pair = readonly [foreground: string, backgrounds: ReadonlyArray<string>];

// The text colours, each over every background it is set on. Over a tinted background (a `*-soft`,
// the lit row of the sidebar) only these: --muted and --faint would fall under 4.5:1 there.
const TEXT_PAIRS: ReadonlyArray<Pair> = [
	[
		'--fg',
		[
			'--bg',
			'--surface',
			'--surface-2',
			'--surface-hover',
			'--elevated',
			'--chrome',
			'--input-fill',
			'--primary-soft',
			'--success-soft',
			'--warning-soft',
			'--danger-soft',
		],
	],
	['--muted', ['--bg', '--surface', '--surface-2', '--surface-hover', '--elevated', '--chrome', '--input-fill']],
	['--faint', ['--bg', '--surface', '--surface-2', '--surface-hover', '--elevated', '--chrome']],
	['--muted-on-tint', ['--primary-soft', '--nav-current-from', '--nav-current-to']],
	['--primary', ['--bg', '--surface', '--surface-2', '--surface-hover', '--elevated']],
	// A filled button's label, in every state it is drawn in: pointed at and pressed too.
	[
		'--primary-fg',
		['--primary', '--primary-hover', '--primary-active', '--danger', '--danger-hover', '--danger-active'],
	],
	['--primary-on-soft', ['--primary-soft']],
	['--nav-current-fg', ['--nav-current-from', '--nav-current-to']],
	['--success', ['--surface', '--success-soft']],
	['--warning', ['--surface', '--warning-soft']],
	['--danger', ['--surface', '--danger-soft']],
];
const UI_PAIRS: ReadonlyArray<Pair> = [
	// A field inside a menu or a popover sits on --elevated.
	['--border-control', ['--bg', '--surface', '--surface-2', '--elevated', '--input-fill']],
	['--focus', ['--bg', '--surface', '--surface-2', '--elevated']],
	['--primary', ['--primary-soft']],
	// A file's category on its icon's chip: an icon, so the UI contrast.
	['--video', ['--video-soft']],
];

function tokensOf(opening: string): ReadonlyMap<string, string> {
	const start = TOKENS.indexOf(opening);
	const body = TOKENS.slice(start + opening.length, TOKENS.indexOf('}', start)).replace(/\/\*[\s\S]*?\*\//g, '');

	return new Map(Array.from(body.matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g), (match) => [match[1] ?? '', match[2] ?? '']));
}

const DARK = tokensOf(':root {');
// The light theme only redefines what changes: the rest is the dark theme's.
const LIGHT = new Map([...DARK, ...tokensOf(":root[data-theme='light'] {")]);

function failingPairs(
	theme: ReadonlyMap<string, string>,
	pairs: ReadonlyArray<Pair>,
	least: number,
): ReadonlyArray<string> {
	return pairs.flatMap(([foreground, backgrounds]) =>
		backgrounds.flatMap((background) => {
			const front = parseOklch(theme.get(foreground) ?? '');
			const back = parseOklch(theme.get(background) ?? '');

			if (front === null || back === null) {
				return [`${foreground} on ${background}: not an oklch() colour`];
			}

			const ratio = contrastRatio(front, back);

			return ratio < least ? [`${foreground} on ${background}: ${ratio.toFixed(2)}`] : [];
		}),
	);
}

describe.each([
	['dark', DARK],
	['light', LIGHT],
])('the %s theme', (_name, theme) => {
	it('sets text at 4.5:1 or more over every background it is used on', () => {
		expect(failingPairs(theme, TEXT_PAIRS, TEXT_RATIO)).toEqual([]);
	});

	it('draws control borders, icons and the focus ring at 3:1 or more', () => {
		expect(failingPairs(theme, UI_PAIRS, UI_RATIO)).toEqual([]);
	});
});
