import { describe, expect, it } from 'vitest';

import { buildZip } from '../../test/sampleFiles';
import { extractContent } from './extractContent';

const SLIDE = '<p:sld><a:p><a:r><a:t>Slide</a:t></a:r></a:p></p:sld>';

describe('extractContent', () => {
	it('reads a text without the control characters the search uses to mark its highlights', async () => {
		const bytes = new TextEncoder().encode('Fatura \u0002paga\u0003 em outubro\tok\n');

		expect(await extractContent('text', bytes)).toEqual({ status: 'ready', text: 'Fatura paga em outubro\tok\n', takenAt: null });
	});

	it('reads the slides of a deck in their order', async () => {
		const deck = buildZip([
			{ name: 'ppt/slides/slide2.xml', content: SLIDE.replace('Slide', 'Segundo') },
			{ name: 'ppt/slides/slide1.xml', content: SLIDE.replace('Slide', 'Primeiro') },
		]);
		const content = await extractContent('presentation', deck);

		expect(content.status === 'ready' ? content.text : '').toMatch(/Primeiro[\s\S]*Segundo/);
	});

	it('refuses an archive of more parts than any document has, before unpacking them', async () => {
		const parts = Array.from({ length: 1001 }, (_, index) => ({ name: `ppt/slides/slide${String(index + 1)}.xml`, content: SLIDE }));

		await expect(extractContent('presentation', buildZip(parts))).rejects.toThrow(/past what a document holds/);
	});
});
