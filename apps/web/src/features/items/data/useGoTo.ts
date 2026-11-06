import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';

import type { ToastAction } from '@/components/toast/toastContext';
import { collectionRoute, folderRoute, ROUTES, STATUS } from '@/constants/archeion';
import { useCurrentUser } from '@/features/session/useCurrentUser';

export type GoTo = {
	// To the folder an item now is in: after moving or restoring it.
	readonly toLocation: (folderId: string) => ToastAction;
	// Into a folder just made.
	readonly intoFolder: (folderId: string) => ToastAction;
	readonly intoCollection: (collectionId: string) => ToastAction;
};

/**
 * The toast actions that take the person to where a change happened. My files is the root's own
 * address, not the root folder's.
 */
export function useGoTo(): GoTo {
	const { t } = useTranslation();
	const navigate = useNavigate();
	// Read from the session's own query, so the dialogs that sit above the signed-in pages use it too.
	const currentUser = useCurrentUser();
	const rootFolderId = currentUser.status === STATUS.signedIn ? currentUser.user.rootFolderId : null;

	function folderAddress(folderId: string): string {
		return folderId === rootFolderId ? ROUTES.home : folderRoute(folderId);
	}

	return {
		toLocation: (folderId) => ({ label: t('toast.goToFolder'), onAction: () => void navigate(folderAddress(folderId)) }),
		intoFolder: (folderId) => ({ label: t('toast.openFolder'), onAction: () => void navigate(folderAddress(folderId)) }),
		intoCollection: (collectionId) => ({ label: t('toast.openCollection'), onAction: () => void navigate(collectionRoute(collectionId)) }),
	};
}
