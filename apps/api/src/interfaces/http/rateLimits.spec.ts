import Fastify, { type FastifyRequest } from 'fastify';
import { describe, expect, it, vi } from 'vitest';

import { LinkPasswordInvalidError } from '../../domain/errors';
import { TooManyPasswordTriesError } from './httpErrors';
import { registerRateLimits, type FailedTriesStore } from './rateLimits';

// The wrong passwords one address may try in a minute on any link.
const WRONG_LINK_PASSWORDS = 10;
const ADDRESS = '203.0.113.7';
const LINK_TOKEN = 'a-link-token';
const REQUEST = {} as FastifyRequest;

type HeldStore = FailedTriesStore & {
	readonly addsStarted: () => number;
	readonly releaseAdds: () => void;
};

// Counts at once, as the database does when its statement commits, and answers the adds only when told: the moment
// between the two is when a try is in the store's count and still running.
function heldStore(): HeldStore {
	const tries = new Map<string, number>();
	const { promise: released, resolve: releaseAdds } = Promise.withResolvers<void>();
	let addsStarted = 0;

	return {
		count: (keyHash) => Promise.resolve(tries.get(keyHash) ?? 0),
		add: async (keyHash) => {
			const counted = (tries.get(keyHash) ?? 0) + 1;

			tries.set(keyHash, counted);
			addsStarted += 1;
			await released;

			return counted;
		},
		clear: (keyHash) => {
			tries.delete(keyHash);

			return Promise.resolve();
		},
		addsStarted: () => addsStarted,
		releaseAdds: () => releaseAdds(),
	};
}

describe('the wrong passwords of a link', () => {
	it('leaves every try left to the tries sent while a wrong one is still being counted', async () => {
		const store = heldStore();
		const { guardLinkPassword } = await registerRateLimits(Fastify(), () => ADDRESS, store);
		const wrongPassword = () => Promise.reject(new LinkPasswordInvalidError());
		const stillChecking = () => new Promise<never>(() => undefined);
		const outcomes: Array<'checked' | 'refused'> = [];
		const othersSent = WRONG_LINK_PASSWORDS - 1;

		const first = guardLinkPassword(REQUEST, LINK_TOKEN, wrongPassword);
		const firstOutcome = expect(first).rejects.toBeInstanceOf(LinkPasswordInvalidError);

		// Counted by the address and by the link.
		await vi.waitFor(() => expect(store.addsStarted()).toBe(2));

		for (let index = 0; index < othersSent; index += 1) {
			const markChecked = () => {
				outcomes.push('checked');

				return stillChecking();
			};

			const markRefused = (error: unknown) => {
				if (error instanceof TooManyPasswordTriesError) {
					outcomes.push('refused');
				}
			};

			void guardLinkPassword(REQUEST, LINK_TOKEN, markChecked).catch(markRefused);
		}

		// Every step of the counter is a promise already settled, so one turn of the event loop lets the tries sent
		// decide all they can before the first one's count is answered.
		await new Promise((resolve) => setTimeout(resolve, 0));
		store.releaseAdds();
		await firstOutcome;
		await vi.waitFor(() => expect(outcomes).toHaveLength(othersSent));

		expect(outcomes.filter((outcome) => outcome === 'checked')).toHaveLength(othersSent);
	});
});
