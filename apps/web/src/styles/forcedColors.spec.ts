import { describe, expect, it } from 'vitest';

const SHEETS: Readonly<Record<string, string>> = import.meta.glob('../**/*.css', {
	query: '?raw',
	import: 'default',
	eager: true,
});
// A bar drawn as a filled span inside its track: the fill is a background, which high contrast drops.
const FILLED_BAR = /^[^{}@,]*(?:bar|progress) span$/;
const FORCED_COLORS = '@media (forced-colors: active)';

type Rule = {
	readonly at: string;
	readonly selector: string;
	readonly body: string;
};

function rulesOf(path: string, text: string): ReadonlyArray<Rule> {
	const code = text.replace(/\/\*[\s\S]*?\*\//g, '');

	return Array.from(code.matchAll(/([^{}@]+)\{([^{}]*)\}/g), (match) => ({
		at: path,
		selector: (match[1] ?? '').trim(),
		body: match[2] ?? '',
	}));
}

// The rules inside the sheet's forced-colors blocks, which run to the end of the sheet at most.
function forcedColorsSelectors(text: string): ReadonlyArray<string> {
	return text
		.split(FORCED_COLORS)
		.slice(1)
		.flatMap((block) => rulesOf('', block).map(({ selector }) => selector));
}

function isFilledBar({ selector, body }: Rule): boolean {
	return FILLED_BAR.test(selector) && /\bbackground\s*:/.test(body);
}

describe('the bars drawn by a fill', () => {
	it('keep showing in high contrast, by a rule of their own for forced colours', () => {
		const offenders = Object.entries(SHEETS).flatMap(([path, text]) =>
			rulesOf(path, text)
				.filter(isFilledBar)
				.filter(({ selector }) => !forcedColorsSelectors(text).includes(selector))
				.map(({ at, selector }) => `${at} ${selector}`),
		);

		expect(offenders).toEqual([]);
	});
});
