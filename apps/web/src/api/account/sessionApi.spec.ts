import { describe, expect, it } from 'vitest';

import { API_PATHS } from '@archeion/shared';

import indexHtml from '../../../index.html?raw';

const PRELOADED_FETCH = /<link rel="preload" href="([^"]+)" as="fetch" crossorigin="anonymous" \/>/;

describe('the session request', () => {
	it('is the one the page preloads, so the app takes the answer already on its way', () => {
		expect(PRELOADED_FETCH.exec(indexHtml)?.[1]).toBe(API_PATHS.me);
	});
});
