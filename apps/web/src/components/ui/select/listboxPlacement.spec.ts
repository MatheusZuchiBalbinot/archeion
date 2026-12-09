import { describe, expect, it } from 'vitest';

import type { Size } from '../placement';
import { listboxPlacement, type Box } from './listboxPlacement';

const VIEWPORT: Size = { width: 1000, height: 800 };
const LIST: Size = { width: 200, height: 150 };

function anchorAt(top: number, left: number): Box {
	return { top, bottom: top + 40, left, width: 160 };
}

describe('listboxPlacement', () => {
	it('opens below the box, at its left and at least as wide', () => {
		expect(listboxPlacement(anchorAt(100, 300), LIST, VIEWPORT)).toEqual({
			top: '144px',
			bottom: '',
			left: '300px',
			minWidth: '160px',
		});
	});

	it('opens above when the window has no room below', () => {
		expect(listboxPlacement(anchorAt(700, 300), LIST, VIEWPORT)).toEqual({
			top: '',
			bottom: '104px',
			left: '300px',
			minWidth: '160px',
		});
	});

	it('pulls back from the right edge of the window', () => {
		expect(listboxPlacement(anchorAt(100, 900), LIST, VIEWPORT).left).toBe('792px');
	});

	it('keeps clear of the left edge on a narrow window', () => {
		expect(listboxPlacement(anchorAt(100, 0), { width: 400, height: 150 }, { width: 320, height: 800 }).left).toBe(
			'8px',
		);
	});
});
