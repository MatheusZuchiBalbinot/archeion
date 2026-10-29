import { useEffect, useState } from 'react';

// "2 minutes ago" moves on by the minute; a finer tick would only re-render for nothing.
const TICK_MS = 60_000;

/**
 * The current time, kept fresh while the component is on screen, for relative dates.
 */
export function useNow(): Date {
	const [now, setNow] = useState(() => new Date());

	useEffect(() => {
		const timer = setInterval(() => setNow(new Date()), TICK_MS);

		return () => clearInterval(timer);
	}, []);

	return now;
}
