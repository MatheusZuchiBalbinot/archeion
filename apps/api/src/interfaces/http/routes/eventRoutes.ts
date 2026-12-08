import { PassThrough } from 'node:stream';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';

import { API_PATHS, DRIVE_STREAM_EVENT, MIME_TYPE } from '@archeion/shared';

import type { IsSessionActive } from '../../../application/auth/isSessionActive';
import type { DriveChangeFeed, DriveStreamMessage } from '../../../application/events/driveChangeFeed';
import { DRIVE_STREAM } from '../../../constants/archeion';
import { KEEP_ALIVE_COMMENT, KEEP_ALIVE_MS, NO_PROXY_BUFFERING } from '../eventStreams';
import { TooManyStreamsError } from '../httpErrors';
import { getCurrentUser, getSessionToken } from '../session';

export type EventRoutesOptions = {
	readonly driveChanges: DriveChangeFeed;
	readonly isSessionActive: IsSessionActive;
};

/**
 * The drive event stream: what changes in the owner's drive, as server-sent events, for the open
 * pages to fetch again what they show. It carries types and ids, never a name. Registered inside a
 * session scope; the session is checked again now and then, since the stream outlives its request.
 */
export async function eventRoutes(app: FastifyInstance, options: EventRoutesOptions): Promise<void> {
	const openStreams = new Set<PassThrough>();

	// Not compressed: a compressor holds the events back until it has enough to squeeze.
	app.get(API_PATHS.driveEvents, { compress: false }, handleStream);
	// Before the server waits for its connections to end: an open stream would hold the shutdown up.
	app.addHook('preClose', endAll);

	async function handleStream(request: FastifyRequest, reply: FastifyReply): Promise<FastifyReply> {
		const { id: ownerId } = getCurrentUser(request);
		const sessionToken = getSessionToken(request);
		const stream = new PassThrough();
		const unsubscribe = options.driveChanges.subscribe(ownerId, send);

		if (unsubscribe === null) {
			throw new TooManyStreamsError(`The owner has ${String(DRIVE_STREAM.maxPerOwner)} streams open`);
		}

		const keepAlive = setInterval(() => stream.write(KEEP_ALIVE_COMMENT), KEEP_ALIVE_MS);
		const sessionCheck = setInterval(() => void endIfSignedOut(), DRIVE_STREAM.sessionCheckMs);

		function send(message: DriveStreamMessage): void {
			// A reader this far behind only falls further: cut off, it reconnects and fetches everything.
			if (stream.writableLength > DRIVE_STREAM.maxPendingBytes) {
				reply.raw.destroy();

				return;
			}

			stream.write(messageOf(message));
		}

		async function endIfSignedOut(): Promise<void> {
			try {
				const isActive = await options.isSessionActive(sessionToken);

				if (!isActive) {
					stream.end();
				}
			} catch (error) {
				// Kept open: a database blip is no sign-out, and the next check asks again.
				request.log.warn({ err: error }, 'could not check the session of an event stream');
			}
		}

		function stop(): void {
			clearInterval(keepAlive);
			clearInterval(sessionCheck);
			unsubscribe?.();
			openStreams.delete(stream);
		}

		openStreams.add(stream);
		reply.raw.on('close', stop);
		// Written at once, it also sends the headers: until then the page would not know it connected.
		stream.write(`retry: ${String(DRIVE_STREAM.reconnectMs)}\n\n`);

		return reply.type(MIME_TYPE.eventStream).headers(NO_PROXY_BUFFERING).send(stream);
	}

	async function endAll(): Promise<void> {
		for (const stream of openStreams) {
			stream.end();
		}

		options.driveChanges.close();
	}
}

function messageOf(message: DriveStreamMessage): string {
	const data = message.type === DRIVE_STREAM_EVENT.change ? message.change : {};

	return `event: ${message.type}\ndata: ${JSON.stringify(data)}\n\n`;
}
