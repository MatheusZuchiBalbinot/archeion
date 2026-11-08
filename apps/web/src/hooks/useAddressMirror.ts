import { useEffect } from 'react';
import { useSearchParams } from 'react-router';

import { useLatest } from './useLatest';

// A parameter's value, or null (or an empty string) for its absence.
export type AddressValues = Readonly<Record<string, string | null>>;

/**
 * Keeps the address's query parameters following a page's own state, replaced and not pushed:
 * Back leaves the page instead of undoing one change at a time. The page reads the address once,
 * when it mounts, and owns the state after: a write that lands late never brings back an older value.
 */
export function useAddressMirror(values: AddressValues): void {
	const [searchParams, setSearchParams] = useSearchParams();
	const valuesRef = useLatest(values);
	// A string, so the effect runs only when a value changes, not on every render's new object.
	const wanted = JSON.stringify(values);

	useEffect(() => {
		const next = new URLSearchParams(searchParams);

		for (const [name, value] of Object.entries(valuesRef.current)) {
			next.delete(name);

			if (value !== null && value !== '') {
				next.set(name, value);
			}
		}

		if (next.toString() === searchParams.toString()) {
			return;
		}

		setSearchParams(next, { replace: true });
	}, [wanted, valuesRef, searchParams, setSearchParams]);
}
