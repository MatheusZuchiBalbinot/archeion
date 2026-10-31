import { describe, expect, it } from 'vitest';

import { extractContent } from '../contents/extractContent';
import { landscapePng } from './samplePhotos';

const SUNSET = {
	skyTop: [52, 64, 140],
	skyHorizon: [250, 160, 90],
	sun: [255, 236, 190],
	farHills: [110, 70, 110],
	nearHills: [40, 30, 50],
	water: [30, 50, 90],
} as const;

describe('landscapePng', () => {
	it('draws a real PNG whose EXIF date the content reader finds', async () => {
		const png = landscapePng({ palette: SUNSET, sunAt: [0.7, 0.45], seed: 3, takenAt: '2025:07:14 18:42:00' });
		const content = await extractContent('photo', png);

		expect([...png.subarray(0, 4)]).toEqual([0x89, 0x50, 0x4e, 0x47]);
		expect(content.status === 'ready' ? content.takenAt?.getFullYear() : null).toBe(2025);
		expect(content.status === 'ready' ? content.takenAt?.getMonth() : null).toBe(6);
	});
});
