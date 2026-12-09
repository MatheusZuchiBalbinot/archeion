import fc from 'fast-check';
import { zipSync } from 'fflate';
import { afterEach, describe, expect, it } from 'vitest';

import { buildZip } from '../../test/sampleFiles';
import { landscapePng } from '../seed/samplePhotos';
import { extractContent } from './extractContent';

const SLIDE = '<p:sld><a:p><a:r><a:t>Slide</a:t></a:r></a:p></p:sld>';
// One byte past the largest part a document may unpack to; zeros pack to almost nothing.
const OVERSIZED_PART_BYTES = 20_000_001;
// oxlint-disable-next-line no-control-regex -- the characters the reader drops from a document's text are what the test looks for.
const CONTROL_CHARACTER = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/;

function wordDocument(paragraph: string): Uint8Array {
	return buildZip([
		{
			name: 'word/document.xml',
			content: `<w:document><w:body><w:p><w:r><w:t>${paragraph}</w:t></w:r></w:p></w:body></w:document>`,
		},
	]);
}

function escapeXml(text: string): string {
	return text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
}

const PALETTE = {
	skyTop: [52, 64, 140],
	skyHorizon: [250, 160, 90],
	sun: [255, 236, 190],
	farHills: [110, 70, 110],
	nearHills: [40, 30, 50],
	water: [30, 50, 90],
} as const;

async function textOf(kind: 'wordDocument', bytes: Uint8Array): Promise<string> {
	const content = await extractContent(kind, bytes);

	return content.status === 'ready' ? content.text : '';
}

describe('extractContent', () => {
	it('reads a text without the control characters the search uses to mark its highlights', async () => {
		const bytes = new TextEncoder().encode('Fatura \u0002paga\u0003 em outubro\tok\n');

		expect(await extractContent('text', bytes)).toEqual({
			status: 'ready',
			text: 'Fatura paga em outubro\tok\n',
			takenAt: null,
		});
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
		const parts = Array.from({ length: 1001 }, (_, index) => ({
			name: `ppt/slides/slide${String(index + 1)}.xml`,
			content: SLIDE,
		}));

		await expect(extractContent('presentation', buildZip(parts))).rejects.toThrow(/past what a document holds/);
	});

	it('refuses a part that unpacks past what a document holds, however small the archive', async () => {
		const bomb = zipSync({ 'word/document.xml': new Uint8Array(OVERSIZED_PART_BYTES) }, { level: 9 });

		await expect(extractContent('wordDocument', bomb)).rejects.toThrow(/past what a document holds/);
	});

	it('reads named and numeric entities, drops a code point past Unicode, and keeps an unknown name as written', async () => {
		const text = await textOf(
			'wordDocument',
			wordDocument('Caf&#233; &amp; ch&#xE1; &#x1F600; &lt;ok&gt; &#99999999;&nada;'),
		);

		expect(text).toBe('Café & chá 😀 <ok> &nada;');
	});

	it('gives back any text it was given escaped, whatever its characters', async () => {
		const printable = fc
			.string({ unit: 'grapheme', maxLength: 60 })
			.filter((text) => !CONTROL_CHARACTER.test(text) && !text.includes('\n'));

		await fc.assert(
			fc.asyncProperty(printable, async (text) => {
				expect(await textOf('wordDocument', wordDocument(escapeXml(text)))).toBe(text.trim());
			}),
		);
	});

	describe('the date of a photo', () => {
		const processZone = process.env.TZ;

		afterEach(() => {
			process.env.TZ = processZone;
		});

		// EXIF keeps the camera's clock with no zone: read in the process's own zone, a server in UTC
		// and one in São Paulo would store hours apart, and a photo of 1 a.m. would fall on the day before.
		it.each(['UTC', 'America/Sao_Paulo', 'Asia/Tokyo'])(
			'keeps the clock of the camera as UTC, with the process in %s',
			async (zone) => {
				process.env.TZ = zone;

				const png = landscapePng({ palette: PALETTE, sunAt: [0.5, 0.5], seed: 1, takenAt: '2025:07:16 01:00:00' });
				const content = await extractContent('photo', png);

				expect(content.status === 'ready' ? content.takenAt?.toISOString() : null).toBe('2025-07-16T01:00:00.000Z');
			},
		);

		it('has no date when the EXIF one is not a date', async () => {
			const png = landscapePng({ palette: PALETTE, sunAt: [0.5, 0.5], seed: 1, takenAt: '0000:00:00 00:00:00' });
			const content = await extractContent('photo', png);

			expect(content.status === 'ready' ? content.takenAt : undefined).toBeNull();
		});
	});
});
