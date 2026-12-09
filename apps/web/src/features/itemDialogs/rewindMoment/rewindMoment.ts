const MS_PER_MINUTE = 60_000;
// "YYYY-MM-DDTHH:mm": what a datetime-local field takes and gives.
const LOCAL_MINUTE_LENGTH = 16;

/** The person's own clock, to the minute. */
export function toLocalMinute(moment: Date): string {
	const local = new Date(moment.getTime() - moment.getTimezoneOffset() * MS_PER_MINUTE);

	return local.toISOString().slice(0, LOCAL_MINUTE_LENGTH);
}

/** Null when it is empty or not a date. */
export function fromLocalMinute(value: string): string | null {
	if (value === '') {
		return null;
	}

	const moment = new Date(value);

	return Number.isNaN(moment.getTime()) ? null : moment.toISOString();
}
