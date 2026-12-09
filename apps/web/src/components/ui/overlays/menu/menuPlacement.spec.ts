import fc from 'fast-check';
import { describe, expect, it } from 'vitest';

import { menuPlacement, type MenuPlacementInput } from './menuPlacement';

const VIEWPORT = { width: 1280, height: 800 };
const PANEL = { width: 220, height: 300 };

function placed(overrides: Partial<MenuPlacementInput>): ReturnType<typeof menuPlacement> {
	const input: MenuPlacementInput = {
		anchor: { top: 100, bottom: 132, left: 600, right: 632 },
		panel: PANEL,
		viewport: VIEWPORT,
		side: 'below',
		align: 'end',
		...overrides,
	};

	return menuPlacement(input);
}

describe('menuPlacement', () => {
	it('opens below the trigger, its end edge lined up with the trigger’s', () => {
		expect(placed({})).toEqual({ top: 136, left: 632 - PANEL.width, side: 'below' });
	});

	it('lines up the start edges when asked', () => {
		expect(placed({ align: 'start' }).left).toBe(600);
	});

	it('flips above when the trigger is near the foot of the window', () => {
		expect(placed({ anchor: { top: 700, bottom: 732, left: 600, right: 632 } })).toEqual({
			top: 700 - 4 - PANEL.height,
			left: 412,
			side: 'above',
		});
	});

	it('opens above when asked and there is room, and flips below when there is not', () => {
		expect(placed({ side: 'above', anchor: { top: 600, bottom: 632, left: 10, right: 42 } }).side).toBe('above');
		expect(placed({ side: 'above', anchor: { top: 40, bottom: 72, left: 10, right: 42 } }).side).toBe('below');
	});

	it('pulls the panel back inside the window at the edges', () => {
		expect(placed({ align: 'start', anchor: { top: 100, bottom: 132, left: 1250, right: 1270 } }).left).toBe(
			1280 - PANEL.width - 8,
		);
		expect(placed({ align: 'end', anchor: { top: 100, bottom: 132, left: 2, right: 30 } }).left).toBe(8);
	});

	it('never leaves the window, wherever the trigger is', () => {
		fc.assert(
			fc.property(
				fc.integer({ min: 0, max: 800 }),
				fc.integer({ min: 0, max: 1280 }),
				fc.boolean(),
				fc.boolean(),
				(top, left, isBelow, isStart) => {
					const anchor = { top, bottom: top + 32, left, right: left + 32 };
					const position = placed({ anchor, side: isBelow ? 'below' : 'above', align: isStart ? 'start' : 'end' });

					expect(position.left).toBeGreaterThanOrEqual(8);
					expect(position.left + PANEL.width).toBeLessThanOrEqual(VIEWPORT.width - 8);
					expect(position.top).toBeGreaterThanOrEqual(8);
					expect(position.top + PANEL.height).toBeLessThanOrEqual(VIEWPORT.height - 8);
				},
			),
		);
	});
});
