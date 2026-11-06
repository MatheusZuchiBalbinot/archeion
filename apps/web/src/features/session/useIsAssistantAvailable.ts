import { STATUS } from '@/constants/archeion';

import { useCurrentUser } from './useCurrentUser';

/**
 * Whether this server has a model set up: without one, what would ask it stays off the screen
 * instead of failing after the click.
 */
export function useIsAssistantAvailable(): boolean {
	const currentUser = useCurrentUser();

	return currentUser.status === STATUS.signedIn && currentUser.user.isAssistantAvailable;
}
