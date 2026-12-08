/**
 * Stands in for the browser's EventSource, which jsdom lacks: it never connects on its own, and a
 * test drives it (open, a message, a drop, a refusal). Every one made is kept in `opened`.
 */
export class FakeEventSource extends EventTarget {
	static readonly CONNECTING = 0;
	static readonly OPEN = 1;
	static readonly CLOSED = 2;
	static readonly opened: Array<FakeEventSource> = [];

	readonly url: string;
	readyState: number = FakeEventSource.CONNECTING;

	constructor(url: string | URL) {
		super();
		this.url = String(url);
		FakeEventSource.opened.push(this);
	}

	close(): void {
		this.readyState = FakeEventSource.CLOSED;
	}

	open(): void {
		this.readyState = FakeEventSource.OPEN;
		this.dispatchEvent(new Event('open'));
	}

	emit(type: string, data: unknown): void {
		this.dispatchEvent(new MessageEvent(type, { data: JSON.stringify(data) }));
	}

	// A dropped connection: the browser tries again on its own.
	drop(): void {
		this.readyState = FakeEventSource.CONNECTING;
		this.dispatchEvent(new Event('error'));
	}

	// An answer other than the stream (401, 429): the browser gives up.
	refuse(): void {
		this.readyState = FakeEventSource.CLOSED;
		this.dispatchEvent(new Event('error'));
	}

	static last(): FakeEventSource {
		const source = FakeEventSource.opened.at(-1);

		if (source === undefined) {
			throw new Error('No event stream was opened');
		}

		return source;
	}
}
