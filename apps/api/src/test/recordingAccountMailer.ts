import type { AccountEmail, AccountMailer } from '../application/auth/accountMailer';

export type RecordingAccountMailer = AccountMailer & {
	// Every email handed over so far, in order.
	readonly sent: () => ReadonlyArray<AccountEmail>;
	// The first email of this kind to this address not taken yet, waiting for it if it was not sent
	// yet: the API sends them after it answers. Fails the test past a few seconds.
	readonly take: (to: string, kind: EmailKind) => Promise<AccountEmail>;
	// The token the email carries, for the kinds whose link has one.
	readonly takeToken: (to: string, kind: EmailKind) => Promise<string>;
};

type EmailKind = AccountEmail['kind'];

type Waiter = {
	readonly to: string;
	readonly kind: EmailKind;
	readonly resolve: (email: AccountEmail) => void;
};

const WAIT_MS = 5000;

/**
 * Stands in for the mail server: keeps each email, token included, for the test to open its link.
 */
export function createRecordingAccountMailer(): RecordingAccountMailer {
	const emails: Array<AccountEmail> = [];
	const taken = new Set<AccountEmail>();
	const waiters: Array<Waiter> = [];

	function send(email: AccountEmail): Promise<void> {
		emails.push(email);

		const waiterIndex = waiters.findIndex((waiter) => matches(email, waiter.to, waiter.kind));

		if (waiterIndex !== -1) {
			const [waiter] = waiters.splice(waiterIndex, 1);

			taken.add(email);
			waiter?.resolve(email);
		}

		return Promise.resolve();
	}

	function take(to: string, kind: EmailKind): Promise<AccountEmail> {
		const found = emails.find((email) => !taken.has(email) && matches(email, to, kind));

		if (found !== undefined) {
			taken.add(found);

			return Promise.resolve(found);
		}

		const { promise, resolve, reject } = Promise.withResolvers<AccountEmail>();
		const waiter: Waiter = { to, kind, resolve };
		const timer = setTimeout(() => reject(new Error(`No ${kind} email to ${to} within ${WAIT_MS} ms`)), WAIT_MS);

		waiters.push(waiter);

		return promise.finally(() => clearTimeout(timer));
	}

	async function takeToken(to: string, kind: EmailKind): Promise<string> {
		const email = await take(to, kind);

		if (!('token' in email)) {
			throw new Error(`A ${kind} email carries no token`);
		}

		return email.token;
	}

	return { send, sent: () => [...emails], take, takeToken };
}

function matches(email: AccountEmail, to: string, kind: EmailKind): boolean {
	return email.to === to && email.kind === kind;
}
