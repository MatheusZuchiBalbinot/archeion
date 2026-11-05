import { describe, expect, it } from 'vitest';

import { nodeIdSchema } from '@archeion/shared';

import { visibleCoverOf } from './albumRules';

const BEACH = nodeIdSchema.parse('01900000-0000-7000-8000-000000000001');
const TRASHED = nodeIdSchema.parse('01900000-0000-7000-8000-000000000002');

describe('visibleCoverOf', () => {
	it('keeps the cover among the files shown, and drops one that is not', () => {
		expect(visibleCoverOf(BEACH, [{ id: BEACH }])).toBe(BEACH);
		expect(visibleCoverOf(TRASHED, [{ id: BEACH }])).toBeNull();
		expect(visibleCoverOf(null, [{ id: BEACH }])).toBeNull();
	});
});
