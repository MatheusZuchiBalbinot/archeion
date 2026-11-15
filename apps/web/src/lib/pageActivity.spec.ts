import { afterEach, describe, expect, it, vi } from 'vitest';

import { whenPageActive } from './pageActivity';

function hideTab(isHidden: boolean): void {
	vi.spyOn(document, 'visibilityState', 'get').mockReturnValue(isHidden ? 'hidden' : 'visible');
}

function goOffline(isOffline: boolean): void {
	vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(!isOffline);
}

afterEach(() => {
	vi.restoreAllMocks();
});

describe('whenPageActive', () => {
	it('goes on at once in a visible tab with a network', async () => {
		await expect(whenPageActive()).resolves.toBeUndefined();
	});

	it('waits for a hidden tab to show again', async () => {
		let isDone = false;

		hideTab(true);

		const waiting = whenPageActive().then(() => {
			isDone = true;
		});

		await Promise.resolve();
		expect(isDone).toBe(false);
		hideTab(false);
		document.dispatchEvent(new Event('visibilitychange'));
		await waiting;
		expect(isDone).toBe(true);
	});

	it('waits for the network to come back', async () => {
		let isDone = false;

		goOffline(true);

		const waiting = whenPageActive().then(() => {
			isDone = true;
		});

		await Promise.resolve();
		expect(isDone).toBe(false);
		goOffline(false);
		window.dispatchEvent(new Event('online'));
		await waiting;
		expect(isDone).toBe(true);
	});
});
