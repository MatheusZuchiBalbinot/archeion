import type { AccountEmail, AccountMailer } from '../application/auth/accountMailer';

export type RecordingAccountMailer = AccountMailer & {
	// Every email handed over so far, in order, once the events waiting were delivered.
	readonly sent: () => Promise<ReadonlyArray<AccountEmail>>;
	// The first email of this kind to this address not taken yet, once the events waiting were
	// delivered. Fails the test when there is none.
	readonly take: (to: string, kind: EmailKind) => Promise<AccountEmail>;
	// The token the email carries, for the kinds whose link has one.
	readonly takeToken: (to: string, kind: EmailKind) => Promise<string>;
};

type EmailKind = AccountEmail['kind'];

/**
 * Stands in for the mail server: keeps each email, token included, for the test to open its link.
 * The worker sends the emails from the events; reading first delivers what the requests left waiting,
 * as the worker would.
 */
export function createRecordingAccountMailer(deliverWaitingEvents: () => Promise<void>): RecordingAccountMailer {
	const emails: Array<AccountEmail> = [];
	const taken = new Set<AccountEmail>();

	function send(email: AccountEmail): Promise<void> {
		emails.push(email);

		return Promise.resolve();
	}

	async function sent(): Promise<ReadonlyArray<AccountEmail>> {
		await deliverWaitingEvents();

		return [...emails];
	}

	async function take(to: string, kind: EmailKind): Promise<AccountEmail> {
		await deliverWaitingEvents();

		const found = emails.find((email) => !taken.has(email) && matches(email, to, kind));

		if (found === undefined) {
			throw new Error(`No ${kind} email to ${to}`);
		}

		taken.add(found);

		return found;
	}

	async function takeToken(to: string, kind: EmailKind): Promise<string> {
		const email = await take(to, kind);

		if (!('token' in email)) {
			throw new Error(`A ${kind} email carries no token`);
		}

		return email.token;
	}

	return { send, sent, take, takeToken };
}

function matches(email: AccountEmail, to: string, kind: EmailKind): boolean {
	return email.to === to && email.kind === kind;
}
