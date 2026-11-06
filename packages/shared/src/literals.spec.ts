import { describe, expect, it } from 'vitest';

import { NODE_KINDS } from './folders';
import { literalsOf } from './literals';

describe('literalsOf', () => {
	it('names every value by itself, and nothing else', () => {
		expect(literalsOf(NODE_KINDS)).toEqual({ folder: 'folder', file: 'file' });
		expect(literalsOf([])).toEqual({});
	});
});
