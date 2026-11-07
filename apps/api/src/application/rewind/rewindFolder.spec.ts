import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { MS_PER_DAY, nodeIdSchema, userIdSchema } from '@archeion/shared';

import { buildRepositories } from '../../composition/repositories';
import { InvalidRewindDateError } from '../../domain/errors';
import { createDatabase } from '../../infrastructure/database/database';
import { createApiActions, type Person } from '../../test/apiActions';
import { buildTestApp, type TestApp } from '../../test/buildTestApp';
import type { Clock } from '../shared/clock';
import { buildMoveToTrash } from '../trash/moveToTrash';
import { buildRestoreFromTrash } from '../trash/restoreFromTrash';
import { buildRestoreFileVersion } from '../versions/restoreFileVersion';
import { buildRewindFolder, type RewindFolder } from './rewindFolder';

// A moment the test chooses, far from the real one, so only the injected clock can make it "now".
const NOW = new Date('2030-06-15T12:00:00.000Z');

describe('rewindFolder against the clock it is given', () => {
	let testApp: TestApp;
	let ana: Person;

	beforeEach(async () => {
		testApp = await buildTestApp();
		ana = await createApiActions(testApp).signInPerson('ana@example.com');
	});

	afterEach(async () => {
		await testApp.close();
	});

	function buildWith(clock: Clock): RewindFolder {
		const { nodes, rewindReader, events, transact, versions } = buildRepositories(createDatabase(testApp.database.pool));
		const steps = {
			moveToTrash: buildMoveToTrash({ transact, events }),
			restoreFromTrash: buildRestoreFromTrash({ transact, events }),
			restoreFileVersion: buildRestoreFileVersion({ versions, events }),
		};

		return buildRewindFolder({ nodes, reader: rewindReader, events, clock, ...steps });
	}

	it('takes the moment as past or future by the clock, not by the machine it runs on', async () => {
		const rewindFolder = buildWith(() => NOW);
		const target = { ownerId: userIdSchema.parse(ana.id), folderId: nodeIdSchema.parse(ana.rootFolderId) };
		const anHourAfterNow = new Date(NOW.getTime() + MS_PER_DAY / 24);
		const aDayBeforeNow = new Date(NOW.getTime() - MS_PER_DAY);

		await expect(rewindFolder.plan({ ...target, at: anHourAfterNow })).rejects.toBeInstanceOf(InvalidRewindDateError);
		await expect(rewindFolder.plan({ ...target, at: aDayBeforeNow })).resolves.toMatchObject({ versions: [], restores: [], removals: [] });
	});
});
