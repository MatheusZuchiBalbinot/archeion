import fc from 'fast-check';
import { describe, expect, it } from 'vitest';

import { cameraClockOf } from './cameraClock';

describe('cameraClockOf', () => {
	it('reads in the local zone the day and time the camera wrote', () => {
		const date = cameraClockOf('2025-07-16T01:00:00.000Z');

		expect([date.getFullYear(), date.getMonth(), date.getDate(), date.getHours(), date.getMinutes()]).toEqual([
			2025, 6, 16, 1, 0,
		]);
	});

	it('keeps the calendar day of any instant', () => {
		const instants = fc.date({
			min: new Date(Date.UTC(2000, 0, 1)),
			max: new Date(Date.UTC(2040, 0, 1)),
			noInvalidDate: true,
		});

		fc.assert(
			fc.property(instants, (instant) => {
				const date = cameraClockOf(instant.toISOString());

				expect([date.getFullYear(), date.getMonth(), date.getDate()]).toEqual([
					instant.getUTCFullYear(),
					instant.getUTCMonth(),
					instant.getUTCDate(),
				]);
			}),
		);
	});
});
