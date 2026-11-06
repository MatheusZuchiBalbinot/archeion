export type AbandonedWorkGate = {
	// Runs the work within the deadline, after any work given up on before has ended.
	run<T>(work: () => Promise<T>): Promise<T>;
};

export class DeadlinePassedError extends Error {}

// The work given up on at its deadline is still running: nothing new starts beside it in time.
export class StillBusyError extends Error {}

/**
 * Waits for the work up to the deadline, then gives up on it: the work itself goes on unwatched, as
 * a promise cannot be stopped, but whoever waits is free again.
 */
export async function withinDeadline<T>(work: Promise<T>, deadlineMs: number): Promise<T> {
	let timer: NodeJS.Timeout | undefined;
	const deadline = new Promise<never>((_resolve, reject) => {
		timer = setTimeout(() => reject(new DeadlinePassedError(`Still running after ${String(deadlineMs)} ms`)), deadlineMs);
	});

	try {
		return await Promise.race([work, deadline]);
	} finally {
		clearTimeout(timer);
	}
}

/**
 * Keeps work given up on at its deadline from piling up: the next work waits for it to end (for a
 * deadline of its own) before it starts, and fails with StillBusyError when it does not end in
 * time. A few files that take long to parse then cost one parse at a time, not one per file.
 */
export function createAbandonedWorkGate(deadlineMs: number): AbandonedWorkGate {
	let leftover: Promise<void> | null = null;

	async function waitForLeftover(): Promise<void> {
		if (leftover === null) {
			return;
		}

		try {
			await withinDeadline(leftover, deadlineMs);
		} catch {
			throw new StillBusyError('Work given up on before is still running');
		}
	}

	async function run<T>(work: () => Promise<T>): Promise<T> {
		await waitForLeftover();

		const running = work();

		try {
			return await withinDeadline(running, deadlineMs);
		} catch (error) {
			if (error instanceof DeadlinePassedError) {
				leftover = settledOf(running);
			}

			throw error;
		}
	}

	function settledOf(running: Promise<unknown>): Promise<void> {
		const settled = running.then(forget, forget);

		function forget(): void {
			if (leftover === settled) {
				leftover = null;
			}
		}

		return settled;
	}

	return { run };
}
