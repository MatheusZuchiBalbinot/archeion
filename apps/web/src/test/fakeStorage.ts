import { vi } from 'vitest';

export type SentForm = {
	readonly url: string;
	readonly fields: ReadonlyArray<readonly [string, FormDataEntryValue]>;
};

export type FakeStorage = {
	readonly sent: ReadonlyArray<SentForm>;
};

export type HeldStorage = FakeStorage & {
	// Answers every form sent so far.
	readonly release: () => void;
};

type Answer = () => void;

/**
 * Replaces XMLHttpRequest, which only the direct upload to storage uses. Each form sent reports
 * half and then all of its progress, and is answered with `status`. Vitest restores the global
 * after each test (`unstubGlobals`).
 */
export function installFakeStorage(status: number): FakeStorage {
	return stubXmlHttpRequest(status, queueMicrotask);
}

/**
 * Like `installFakeStorage`, but each form waits for `release`: an upload stays in flight for as
 * long as the test needs.
 */
export function installHeldStorage(status: number): HeldStorage {
	const held: Answer[] = [];
	const storage = stubXmlHttpRequest(status, (answer) => held.push(answer));

	function release(): void {
		for (const answer of held.splice(0)) {
			answer();
		}
	}

	return { ...storage, release };
}

function stubXmlHttpRequest(status: number, scheduleAnswer: (answer: Answer) => void): FakeStorage {
	const sent: SentForm[] = [];

	class FakeXMLHttpRequest {
		readonly upload = new EventTarget();
		status = 0;
		private readonly events = new EventTarget();
		private url = '';

		addEventListener(type: string, listener: EventListener): void {
			this.events.addEventListener(type, listener);
		}

		open(_method: string, url: string): void {
			this.url = url;
		}

		send(body: FormData): void {
			sent.push({ url: this.url, fields: [...body.entries()] });
			scheduleAnswer(() => this.answer());
		}

		abort(): void {
			this.events.dispatchEvent(new Event('abort'));
		}

		private answer(): void {
			this.upload.dispatchEvent(new ProgressEvent('progress', { lengthComputable: true, loaded: 1, total: 2 }));
			this.upload.dispatchEvent(new ProgressEvent('progress', { lengthComputable: true, loaded: 2, total: 2 }));
			this.status = status;
			this.events.dispatchEvent(new Event('load'));
		}
	}

	vi.stubGlobal('XMLHttpRequest', FakeXMLHttpRequest);

	return { sent };
}
