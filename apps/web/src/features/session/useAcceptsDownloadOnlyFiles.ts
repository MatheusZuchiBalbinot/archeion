import { STATUS } from '@/constants/archeion';

import { useCurrentUser } from './useCurrentUser/useCurrentUser';

/**
 * Whether this server keeps files of any name, to be downloaded only: then the browser leaves the
 * type to the API instead of refusing a name it does not know.
 */
export function useAcceptsDownloadOnlyFiles(): boolean {
	const currentUser = useCurrentUser();

	return currentUser.status === STATUS.signedIn && currentUser.user.acceptsDownloadOnlyFiles;
}
