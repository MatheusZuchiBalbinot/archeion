import { describe, expect, it } from 'vitest';

import { DEFAULT_ORDER, nextOrder } from './childrenOrder';

describe('nextOrder', () => {
	it('starts a new field in its usual direction', () => {
		expect(nextOrder(DEFAULT_ORDER, 'modified')).toEqual({ field: 'modified', direction: 'desc' });
		expect(nextOrder({ field: 'size', direction: 'asc' }, 'name')).toEqual({ field: 'name', direction: 'asc' });
	});

	it('turns the same field around', () => {
		expect(nextOrder(DEFAULT_ORDER, 'name')).toEqual({ field: 'name', direction: 'desc' });
		expect(nextOrder({ field: 'size', direction: 'desc' }, 'size')).toEqual({ field: 'size', direction: 'asc' });
	});
});
