import { describe, expect, it } from 'vitest';

import indexHtml from '../index.html?raw';

const THEME_COLOR =
	/<meta name="theme-color" media="\(prefers-color-scheme: (dark|light)\)" content="(#[0-9a-f]{6})" \/>/g;
const INLINE_STYLE = /<style>([\s\S]*?)<\/style>/;
const LIGHT_SCHEME_BLOCK = /@media \(prefers-color-scheme: light\) \{([\s\S]*?)\}\s*\}/;
const BACKGROUND = /background: (#[0-9a-f]{6});/;
const ROOT_CONTENT = /<div id="root">([\s\S]*?)<\/div>/;

describe('the page before its scripts and sheets arrive', () => {
	it("is painted in the system theme's background, the color the browser's bar already shows", () => {
		const themeColors = new Map(Array.from(indexHtml.matchAll(THEME_COLOR), (match) => [match[1], match[2]]));
		const inlineStyle = INLINE_STYLE.exec(indexHtml)?.[1] ?? '';
		const lightBlock = LIGHT_SCHEME_BLOCK.exec(inlineStyle)?.[1] ?? '';
		const darkPart = inlineStyle.replace(LIGHT_SCHEME_BLOCK, '');

		expect(BACKGROUND.exec(darkPart)?.[1]).toBe(themeColors.get('dark'));
		expect(BACKGROUND.exec(lightBlock)?.[1]).toBe(themeColors.get('light'));
	});

	it('shows the brand mark until the app draws', () => {
		expect(ROOT_CONTENT.exec(indexHtml)?.[1]).toContain('brand-mark.svg');
	});
});
