// The page's own changes sent and not answered yet. The drive's live refresh waits for them: a
// refetch that lands before their answer would show the drive without them for a moment.
let pendingCount = 0;
const waiters = new Set<() => void>();

/**
 * Counts a change while it is on its way; gives back the same answer.
 */
export function trackPendingChange<T>(change: Promise<T>): Promise<T> {
	pendingCount += 1;

	return change.finally(settle);
}

/**
 * Resolves once none of the page's changes is on its way.
 */
export function whenNoPendingChanges(): Promise<void> {
	if (pendingCount === 0) {
		return Promise.resolve();
	}

	return new Promise((resolve) => waiters.add(resolve));
}

function settle(): void {
	pendingCount -= 1;

	if (pendingCount > 0) {
		return;
	}

	for (const resolve of waiters) {
		resolve();
	}

	waiters.clear();
}
