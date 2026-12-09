import fc from 'fast-check';
import { describe, expect, it } from 'vitest';

import type { AnchorBox } from '../placement';
import { TOOLTIP_SIDE, tooltipPlacement } from './tooltipPlacement';

const VIEWPORT = { width: 1280, height: 800 };
const TOOLTIP = { width: 120, height: 24 };

function anchorAt(left: number, top: number, size = 32): AnchorBox {
	return { top, bottom: top + size, left, right: left + size };
}

describe('tooltipPlacement', () => {
	it('sits above its element, its right edge lined up with the element’s', () => {
		expect(tooltipPlacement(anchorAt(600, 400), TOOLTIP, VIEWPORT, TOOLTIP_SIDE.above)).toEqual({
			top: 370,
			left: 512,
			side: TOOLTIP_SIDE.above,
		});
	});

	it('goes below when there is no room above', () => {
		expect(tooltipPlacement(anchorAt(600, 10), TOOLTIP, VIEWPORT, TOOLTIP_SIDE.above)).toEqual({
			top: 48,
			left: 512,
			side: TOOLTIP_SIDE.below,
		});
	});

	it('stays below when asked, and goes above only when below has no room', () => {
		expect(tooltipPlacement(anchorAt(600, 400), TOOLTIP, VIEWPORT, TOOLTIP_SIDE.below).side).toBe(TOOLTIP_SIDE.below);
		expect(tooltipPlacement(anchorAt(600, 770), TOOLTIP, VIEWPORT, TOOLTIP_SIDE.below).side).toBe(TOOLTIP_SIDE.above);
	});

	it('slides in from the window’s left edge rather than leave it', () => {
		expect(tooltipPlacement(anchorAt(0, 400), TOOLTIP, VIEWPORT, TOOLTIP_SIDE.above).left).toBe(8);
	});

	it('sits beside a tall strip, halfway down it', () => {
		const strip = { top: 0, bottom: 800, left: 240, right: 246 };

		expect(tooltipPlacement(strip, TOOLTIP, VIEWPORT, TOOLTIP_SIDE.right)).toEqual({
			top: 388,
			left: 252,
			side: TOOLTIP_SIDE.right,
		});
	});

	it('keeps the tooltip inside the window wherever the element is', () => {
		const anchors = fc.record({ left: fc.integer({ min: 0, max: 1248 }), top: fc.integer({ min: 0, max: 768 }) });
		const sides = fc.constantFrom(TOOLTIP_SIDE.above, TOOLTIP_SIDE.below);

		fc.assert(
			fc.property(anchors, sides, ({ left, top }, side) => {
				const position = tooltipPlacement(anchorAt(left, top), TOOLTIP, VIEWPORT, side);

				expect(position.left).toBeGreaterThanOrEqual(8);
				expect(position.left + TOOLTIP.width).toBeLessThanOrEqual(VIEWPORT.width - 8);
				expect(position.top).toBeGreaterThanOrEqual(0);
				expect(position.top + TOOLTIP.height).toBeLessThanOrEqual(VIEWPORT.height);
			}),
		);
	});
});
