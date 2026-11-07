import { describe, expect, it } from 'vitest';

import { EVENT_TONE, eventToneOf } from './eventTone';

describe('eventToneOf', () => {
	it('reds what went away, greens what was made or came back, blues a change', () => {
		expect(eventToneOf('trashed')).toBe(EVENT_TONE.danger);
		expect(eventToneOf('created')).toBe(EVENT_TONE.success);
		expect(eventToneOf('restored')).toBe(EVENT_TONE.success);
		expect(eventToneOf('moved')).toBe(EVENT_TONE.info);
		expect(eventToneOf('shared')).toBe(EVENT_TONE.shared);
		expect(eventToneOf('viewed')).toBe(EVENT_TONE.neutral);
	});
});
