import { STATUS } from '@/constants/archeion';

import { useCurrentUser } from './useCurrentUser/useCurrentUser';

/** Without a model, what would ask it stays off the screen instead of failing after the click. */
export function useIsAssistantAvailable(): boolean {
	const currentUser = useCurrentUser();

	return currentUser.status === STATUS.signedIn && currentUser.user.isAssistantAvailable;
}
