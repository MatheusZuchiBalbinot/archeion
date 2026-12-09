import { describe, expect, it } from 'vitest';

import { nodeIdSchema, userIdSchema, type DriveChange } from '@archeion/shared';

import type { DriveStreamMessage } from '../../application/events/driveChangeFeed';
import { createDriveChangeHub } from './driveChangeHub';

const MAX_STREAMS = 2;
const ANA = userIdSchema.parse('01900000-0000-7000-8000-00000000a0a0');
const BRUNO = userIdSchema.parse('01900000-0000-7000-8000-00000000b0b0');
const FOLDER_CREATED: DriveChange = {
	type: 'folder_created',
	folderIds: [nodeIdSchema.parse('01900000-0000-7000-8000-0000000f0000')],
	jobId: null,
};

describe('createDriveChangeHub', () => {
	function recorder(): {
		readonly heard: Array<DriveStreamMessage>;
		readonly listener: (message: DriveStreamMessage) => void;
	} {
		const heard: Array<DriveStreamMessage> = [];

		return { heard, listener: (message) => heard.push(message) };
	}

	it("tells each change only to the owner's streams", () => {
		const hub = createDriveChangeHub(MAX_STREAMS);
		const ana = recorder();
		const bruno = recorder();

		hub.subscribe(ANA, ana.listener);
		hub.subscribe(BRUNO, bruno.listener);
		hub.publish(ANA, FOLDER_CREATED);

		expect(ana.heard).toEqual([{ type: 'change', change: FOLDER_CREATED }]);
		expect(bruno.heard).toEqual([]);
	});

	it('refuses a stream past the most an owner may open, and takes one again once another stopped', () => {
		const hub = createDriveChangeHub(MAX_STREAMS);
		const first = hub.subscribe(ANA, recorder().listener);

		hub.subscribe(ANA, recorder().listener);

		expect(hub.subscribe(ANA, recorder().listener)).toBeNull();
		expect(hub.subscribe(BRUNO, recorder().listener)).not.toBeNull();

		first?.();
		first?.();

		expect(hub.subscribe(ANA, recorder().listener)).not.toBeNull();
		expect(hub.subscribe(ANA, recorder().listener)).toBeNull();
	});

	it('tells nothing to a stream that stopped, and forgets an owner with none left', () => {
		const hub = createDriveChangeHub(MAX_STREAMS);
		const ana = recorder();
		const unsubscribe = hub.subscribe(ANA, ana.listener);

		unsubscribe?.();
		hub.publish(ANA, FOLDER_CREATED);

		expect(ana.heard).toEqual([]);
		expect(hub.ownerCount()).toBe(0);
	});

	it('tells every stream to fetch everything again', () => {
		const hub = createDriveChangeHub(MAX_STREAMS);
		const ana = recorder();
		const bruno = recorder();

		hub.subscribe(ANA, ana.listener);
		hub.subscribe(BRUNO, bruno.listener);
		hub.resyncAll();

		expect([...ana.heard, ...bruno.heard]).toEqual([{ type: 'resync' }, { type: 'resync' }]);
	});
});
