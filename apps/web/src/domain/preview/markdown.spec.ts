import { describe, expect, it } from 'vitest';

import { parseInline, parseMarkdown } from './markdown';

describe('parseMarkdown', () => {
	it('reads headings, paragraphs joined across lines and rules', () => {
		expect(parseMarkdown('# Viagem\n\nPrimeiro dia\nem Lisboa.\n\n---')).toEqual([
			{ type: 'heading', level: 1, content: [{ type: 'text', text: 'Viagem' }] },
			{ type: 'paragraph', content: [{ type: 'text', text: 'Primeiro dia em Lisboa.' }] },
			{ type: 'rule' },
		]);
	});

	it('reads ordered and unordered lists as separate blocks', () => {
		expect(parseMarkdown('- pão\n- café\n\n1. acordar\n2. sair')).toEqual([
			{ type: 'list', isOrdered: false, items: [[{ type: 'text', text: 'pão' }], [{ type: 'text', text: 'café' }]] },
			{ type: 'list', isOrdered: true, items: [[{ type: 'text', text: 'acordar' }], [{ type: 'text', text: 'sair' }]] },
		]);
	});

	it('keeps fenced code exactly, Markdown inside it included', () => {
		expect(parseMarkdown('```\n# não é título\n  recuo\n```')).toEqual([{ type: 'code', text: '# não é título\n  recuo' }]);
	});

	it('reads a quote over several lines', () => {
		expect(parseMarkdown('> uma\n> frase')).toEqual([{ type: 'quote', content: [{ type: 'text', text: 'uma frase' }] }]);
	});
});

describe('parseInline', () => {
	it('reads code, bold, italic and links inside text', () => {
		expect(parseInline('use `npm`, **sempre** e *já*: [docs](https://exemplo.com)')).toEqual([
			{ type: 'text', text: 'use ' },
			{ type: 'code', text: 'npm' },
			{ type: 'text', text: ', ' },
			{ type: 'strong', text: 'sempre' },
			{ type: 'text', text: ' e ' },
			{ type: 'em', text: 'já' },
			{ type: 'text', text: ': ' },
			{ type: 'link', text: 'docs', href: 'https://exemplo.com' },
		]);
	});

	it('leaves a link to anything but http, https or mailto as plain text', () => {
		expect(parseInline('[clique](javascript:alert(1))')).toEqual([
			{ type: 'text', text: 'clique' },
			{ type: 'text', text: ')' },
		]);
	});
});
