import { useQuery } from '@tanstack/react-query';

import { demoAvailabilityQuery, startDemo } from '@/api/account/sessionApi';
import { QUERY_KEYS } from '@/api/queryKeys';
import { useApiMutation } from '@/api/useApiMutation';

export type DemoEntry = {
	readonly isAvailable: boolean;
	readonly isStarting: boolean;
	readonly start: () => void;
};

/**
 * "Try it", where the server offers the shared demonstration. Once the session is set, asking who is
 * there again is what takes the page to the files.
 */
export function useDemoEntry(): DemoEntry {
	const availability = useQuery(demoAvailabilityQuery);
	const starting = useApiMutation({ call: startDemo, invalidates: [QUERY_KEYS.me], failureDisplay: 'toast' });
	const isAvailable = availability.data?.ok === true && availability.data.data.isAvailable;

	return { isAvailable, isStarting: starting.isRunning, start: () => void starting.run(undefined) };
}
