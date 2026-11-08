import { describe, expect, it } from 'vitest';

import type { UsageResponse } from '@archeion/shared';

import { sharesByCategory } from './storageShares';

describe('sharesByCategory', () => {
	it('adds up the bytes and files of each kind, largest first', () => {
		const usage: UsageResponse = {
			usedBytes: 700,
			quotaBytes: 1000,
			itemCount: 6,
			itemLimit: 100,
			aiRequestsToday: 0,
			aiRequestsPerDay: 100,
			trashBytes: 0,
			trashFiles: 0,
			versionBytes: 0,
			byContentType: [
				{ contentType: 'image/png', bytes: 100, files: 1 },
				{ contentType: 'application/pdf', bytes: 200, files: 2 },
				{ contentType: 'image/jpeg', bytes: 400, files: 3 },
			],
		};

		expect(sharesByCategory(usage)).toEqual([
			{ category: 'image', bytes: 500, files: 4 },
			{ category: 'document', bytes: 200, files: 2 },
		]);
	});
});
