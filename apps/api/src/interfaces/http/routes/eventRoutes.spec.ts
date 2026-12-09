import type { AddressInfo } from 'node:net';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { API_PATHS } from '@archeion/shared';

import { DRIVE_STREAM } from '../../../constants/archeion';
import { createApiActions, type ApiActions, type Person } from '../../../test/apiActions';
import { buildTestApp, SAME_ORIGIN, type TestApp } from '../../../test/buildTestApp';
import { KEEP_ALIVE_MS } from '../eventStreams';

type StreamMessage = { readonly event: string; readonly data: unknown };

type OpenStream = {
	readonly status: number;
	// Reads on until `isDone` holds for what came so far, or the stream ends; resolves with all of it.
	readonly readUntil: (isDone: (read: StreamRead) => boolean) => Promise<StreamRead>;
	readonly close: () => void;
};

type StreamRead = {
	readonly messages: ReadonlyArray<StreamMessage>;
	readonly text: string;
	readonly hasEnded: boolean;
};

const MESSAGE_SEPARATOR = '\n\n';
const RESYNC = { event: 'resync', data: {} };

describe('the drive event stream', () => {
	let testApp: TestApp;
	let actions: ApiActions;
	let ana: Person;
	let origin: string;
	let openStreams: Array<OpenStream>;

	beforeEach(async () => {
		testApp = await buildTestApp();
		actions = createApiActions(testApp);
		ana = await actions.signInPerson('ana@example.com');
		await testApp.app.listen({ host: '127.0.0.1', port: 0 });

		const { port } = testApp.app.server.address() as AddressInfo;

		origin = `http://127.0.0.1:${String(port)}`;
		openStreams = [];
	});

	afterEach(async () => {
		vi.useRealTimers();

		for (const stream of openStreams) {
			stream.close();
		}

		await testApp.close();
	});

	async function openStream(person: Person): Promise<OpenStream> {
		const aborter = new AbortController();
		const response = await fetch(`${origin}${API_PATHS.driveEvents}`, {
			headers: { cookie: person.cookie },
			signal: aborter.signal,
		});
		const reader = response.body?.getReader();
		const decoder = new TextDecoder();
		let text = '';
		let hasEnded = false;

		async function readUntil(isDone: (read: StreamRead) => boolean): Promise<StreamRead> {
			while (!isDone(readSoFar()) && !hasEnded && reader !== undefined) {
				const chunk = await reader.read();

				hasEnded = chunk.done;
				text += decoder.decode(chunk.value, { stream: !chunk.done });
			}

			return readSoFar();
		}

		function readSoFar(): StreamRead {
			return { messages: messagesOf(text), text, hasEnded };
		}

		const stream = { status: response.status, readUntil, close: () => aborter.abort() };

		openStreams.push(stream);

		return stream;
	}

	// The stream is ready once the API listens to the database, which it says with a resync.
	async function openReadyStream(person: Person): Promise<OpenStream> {
		const stream = await openStream(person);

		await stream.readUntil(hasResync);

		return stream;
	}

	it("tells an open page each change to its owner's drive, and nothing of anyone else's", async () => {
		const bruno = await actions.signInPerson('bruno@example.com');
		const stream = await openReadyStream(ana);

		await actions.createFolder(bruno, bruno.rootFolderId, 'Contas');
		await actions.createFolder(ana, ana.rootFolderId, 'Viagem');

		const read = await stream.readUntil((soFar) => soFar.messages.some(isChange));

		expect(read.messages).toEqual([
			RESYNC,
			{ event: 'change', data: { type: 'folder_created', folderIds: [ana.rootFolderId], jobId: null } },
		]);
	});

	it('opens at once, telling how long to wait before reconnecting', async () => {
		await openReadyStream(ana);

		const second = await openStream(ana);
		const read = await second.readUntil((soFar) => soFar.text.includes(MESSAGE_SEPARATOR));

		expect(second.status).toBe(200);
		expect(read.text).toBe(`retry: ${String(DRIVE_STREAM.reconnectMs)}${MESSAGE_SEPARATOR}`);
	});

	it('refuses a stream past the most one person may have open', async () => {
		for (const _stream of Array.from({ length: DRIVE_STREAM.maxPerOwner })) {
			expect((await openStream(ana)).status).toBe(200);
		}

		const refused = await actions.send(ana, 'GET', API_PATHS.driveEvents);

		expect(refused.statusCode).toBe(429);
		expect(refused.json()).toMatchObject({ error: { code: 'rate_limited' } });
	});

	it('keeps a quiet stream open with a comment now and then, which every reader skips', async () => {
		vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });

		const stream = await openReadyStream(ana);

		vi.advanceTimersByTime(KEEP_ALIVE_MS);

		const read = await stream.readUntil((soFar) => soFar.text.includes(': keep-alive'));

		expect(read.messages).toEqual([RESYNC]);
	});

	it('ends the stream once its session is signed out', async () => {
		vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });

		const stream = await openReadyStream(ana);

		await testApp.app.inject({
			method: 'POST',
			url: API_PATHS.signOut,
			headers: { ...SAME_ORIGIN, cookie: ana.cookie },
		});
		vi.advanceTimersByTime(DRIVE_STREAM.sessionCheckMs);

		expect((await stream.readUntil(() => false)).hasEnded).toBe(true);
	});

	it('ends the open streams when the app closes, instead of holding the shutdown', async () => {
		const stream = await openReadyStream(ana);

		await testApp.app.close();

		expect((await stream.readUntil(() => false)).hasEnded).toBe(true);
	});
});

function messagesOf(text: string): ReadonlyArray<StreamMessage> {
	return text
		.split(MESSAGE_SEPARATOR)
		.slice(0, -1)
		.flatMap((block) => messageOf(block));
}

// A comment block (a keep-alive) is no message.
function messageOf(block: string): ReadonlyArray<StreamMessage> {
	const lines = block.split('\n');
	const event = lines.find((line) => line.startsWith('event: '))?.slice('event: '.length);
	const data = lines.find((line) => line.startsWith('data: '))?.slice('data: '.length);

	if (event === undefined || data === undefined) {
		return [];
	}

	return [{ event, data: JSON.parse(data) as unknown }];
}

function hasResync(read: StreamRead): boolean {
	return read.messages.some((message) => message.event === 'resync');
}

function isChange(message: StreamMessage): boolean {
	return message.event === 'change';
}
