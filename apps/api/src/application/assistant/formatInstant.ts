// "2026-10-30 14:05": a wall-clock time a model reads without mistaking the zone.
const INSTANT_FORMAT: Intl.DateTimeFormatOptions = {
	year: 'numeric',
	month: '2-digit',
	day: '2-digit',
	hour: '2-digit',
	minute: '2-digit',
	hourCycle: 'h23',
};

export function formatInstant(instant: Date, timeZone: string): string {
	return new Intl.DateTimeFormat('sv-SE', { ...INSTANT_FORMAT, timeZone }).format(instant);
}

// What the browser sent, when it names a zone this runtime knows; UTC otherwise.
export function knownTimeZoneOr(timeZone: string, fallback: string): string {
	try {
		new Intl.DateTimeFormat('en', { timeZone });

		return timeZone;
	} catch {
		// An unknown zone throws a RangeError: the turn goes on in the fallback zone.
		return fallback;
	}
}
