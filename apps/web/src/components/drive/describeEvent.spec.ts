import i18n from 'i18next';
import { describe, expect, it } from 'vitest';

import { describeEvent } from './describeEvent';

const AT = '2026-10-28T12:00:00.000Z';

describe('describeEvent', () => {
	it('tells a folder taken back in time with the moment it went back to', () => {
		const event = { kind: 'rewound', at: AT, name: null, folder: null, rewoundTo: '2026-10-20T15:30:00.000Z' } as const;

		expect(describeEvent(event, i18n.t)).toMatch(/^Voltou a .*2026/);
	});

	it('still says it went back when the moment is not known', () => {
		const event = { kind: 'rewound', at: AT, name: null, folder: null, rewoundTo: null } as const;

		expect(describeEvent(event, i18n.t)).toBe(i18n.t('details.events.rewoundSomewhen'));
	});
});
