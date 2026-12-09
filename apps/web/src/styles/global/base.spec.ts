import { describe, expect, it } from 'vitest';

// The sheet as text (see tokens.spec.ts for why Vitest needs its config to read it).
const BASE: string =
	Object.values(import.meta.glob('./base.css', { query: '?raw', import: 'default', eager: true }))[0] ?? '';
// The browser gives form controls their own font and spacing instead of the page's.
const CONTROLS: ReadonlyArray<string> = ['button', 'input', 'select', 'textarea'];

type Rule = {
	readonly selectors: ReadonlyArray<string>;
	readonly body: string;
};

function rulesOf(sheet: string): ReadonlyArray<Rule> {
	const code = sheet.replace(/\/\*[\s\S]*?\*\//g, '');

	return Array.from(code.matchAll(/([^{}@]+)\{([^{}]*)\}/g), (match) => ({
		selectors: (match[1] ?? '').split(',').map((selector) => selector.trim()),
		body: match[2] ?? '',
	}));
}

function controlsRuleHas(declaration: RegExp): boolean {
	return rulesOf(BASE).some(
		({ selectors, body }) => CONTROLS.every((control) => selectors.includes(control)) && declaration.test(body),
	);
}

describe('base.css', () => {
	it('gives every form control the page font', () => {
		expect(controlsRuleHas(/font:\s*inherit;/)).toBe(true);
	});

	it('gives every form control the page word spacing, which `font` does not carry', () => {
		expect(controlsRuleHas(/word-spacing:\s*inherit;/)).toBe(true);
	});
});
