import axe from 'axe-core';
import { expect } from 'vitest';

/**
 * Runs axe on the whole document. jsdom has no layout, so axe reports contrast as
 * "incomplete" rather than as a violation: contrast is checked in the browser.
 */
export async function expectNoAxeViolations(): Promise<void> {
	const results = await axe.run(document);

	expect(results.violations).toEqual([]);
}
