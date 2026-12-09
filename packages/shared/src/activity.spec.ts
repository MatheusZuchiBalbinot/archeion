import { describe, expect, it } from 'vitest';

import { ACTIVITY_KIND_EVENTS, activityKindSchema, eventKindsOf, groupOfEvent, NODE_EVENT_KINDS } from './activity';

describe('eventKindsOf', () => {
	it('takes a group to its kinds of event, and a kind of event to itself', () => {
		expect(eventKindsOf('access')).toEqual(ACTIVITY_KIND_EVENTS.access);
		expect(eventKindsOf('trashed')).toEqual(['trashed']);
	});

	it('finds every kind of event in the group that lists it', () => {
		for (const group of activityKindSchema.options) {
			for (const event of ACTIVITY_KIND_EVENTS[group]) {
				expect(groupOfEvent(event)).toBe(group);
			}
		}
	});

	it('leaves no kind of event out of every group', () => {
		const grouped = Object.values(ACTIVITY_KIND_EVENTS).flat();

		expect([...grouped].sort()).toEqual([...NODE_EVENT_KINDS].sort());
	});
});
