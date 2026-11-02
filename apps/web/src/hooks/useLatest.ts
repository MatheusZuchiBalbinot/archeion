import { useLayoutEffect, useRef } from 'react';

/**
 * A ref that always holds the latest value, for a listener or a timer that reads it without being
 * set up again on every render. Synced before paint, never during render.
 */
export function useLatest<T>(value: T): { readonly current: T } {
	const ref = useRef(value);

	useLayoutEffect(() => {
		ref.current = value;
	});

	return ref;
}
