export class DeadlinePassedError extends Error {}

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
