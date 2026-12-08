import type { Page } from '@playwright/test';

/**
 * Keeps the drive as it is and the network quiet for the screenshots. Opening a file is recorded as
 * an event, so it is answered without being kept. The drive's event stream stays open as long as the
 * page, so "networkidle" would never come: it is answered with no content, which tells the browser
 * not to try again.
 */
export async function quietDrive(page: Page): Promise<void> {
	await page.route('**/api/files/*/access', (route) => route.fulfill({ status: 204 }));
	await page.route('**/api/events', (route) => route.fulfill({ status: 204 }));
}
