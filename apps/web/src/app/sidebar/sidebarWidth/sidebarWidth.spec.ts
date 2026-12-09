import { describe, expect, it } from 'vitest';

import {
	clampSidebarWidth,
	parseStoredWidth,
	SIDEBAR_DEFAULT_WIDTH,
	SIDEBAR_MAX_WIDTH,
	SIDEBAR_MIN_WIDTH,
	widthAfterKey,
} from './sidebarWidth';

describe('clampSidebarWidth', () => {
	it('keeps a width within the limits, in whole pixels', () => {
		expect(clampSidebarWidth(300.6)).toBe(301);
		expect(clampSidebarWidth(10)).toBe(SIDEBAR_MIN_WIDTH);
		expect(clampSidebarWidth(5000)).toBe(SIDEBAR_MAX_WIDTH);
	});
});

describe('widthAfterKey', () => {
	it('steps with the arrows, further with Shift, and jumps to the ends with Home and End', () => {
		expect(widthAfterKey(264, 'ArrowRight', false)).toBe(280);
		expect(widthAfterKey(264, 'ArrowLeft', true)).toBe(SIDEBAR_MIN_WIDTH);
		expect(widthAfterKey(264, 'Home', false)).toBe(SIDEBAR_MIN_WIDTH);
		expect(widthAfterKey(264, 'End', false)).toBe(SIDEBAR_MAX_WIDTH);
		expect(widthAfterKey(SIDEBAR_MAX_WIDTH, 'ArrowRight', false)).toBe(SIDEBAR_MAX_WIDTH);
	});

	it('leaves any other key alone', () => {
		expect(widthAfterKey(264, 'Enter', false)).toBeNull();
	});
});

describe('parseStoredWidth', () => {
	it('reads a stored width, kept within the limits, and falls back to the default otherwise', () => {
		expect(parseStoredWidth('320')).toBe(320);
		expect(parseStoredWidth('9999')).toBe(SIDEBAR_MAX_WIDTH);
		expect(parseStoredWidth('wide')).toBe(SIDEBAR_DEFAULT_WIDTH);
		expect(parseStoredWidth(null)).toBe(SIDEBAR_DEFAULT_WIDTH);
	});
});
