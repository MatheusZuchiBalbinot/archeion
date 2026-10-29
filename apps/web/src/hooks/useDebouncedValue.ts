import { useEffect, useState } from 'react';

/**
 * The value, once it has stayed the same for `delayMs`: for asking the API only when typing pauses.
 */
export function useDebouncedValue<TValue>(value: TValue, delayMs: number): TValue {
	const [settled, setSettled] = useState(value);

	useEffect(() => {
		const timer = setTimeout(() => setSettled(value), delayMs);

		return () => clearTimeout(timer);
	}, [value, delayMs]);

	return settled;
}
