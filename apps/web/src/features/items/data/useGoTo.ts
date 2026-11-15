import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';

import type { ToastAction } from '@/components/toast/toastContext';
import { collectionRoute, folderRoute, ROUTES, STATUS } from '@/constants/archeion';
import { useSpotlight } from '@/features/items/spotlight/spotlightContext';
import { useCurrentUser } from '@/features/session/useCurrentUser';

export type GoTo = {
	// To the folder an item now is in: after moving or restoring it.
	readonly toLocation: (folderId: string) => ToastAction;
	// Into a folder just made.
	readonly intoFolder: (folderId: string) => ToastAction;
	readonly intoCollection: (collectionId: string) => ToastAction;
	// Opens the folder an item is in, the item lit up there once the list shows it.
	readonly showInFolder: (item: LocatedItem) => void;
};

// An item and the folder it is in.
export type LocatedItem = {
	readonly id: string;
	readonly parentId: string;
};

/**
 * The ways to where something is: toast actions after a change, and an item's own folder. My files
 * is the root's own address, not the root folder's.
 */
export function useGoTo(): GoTo {
	const { t } = useTranslation();
	const navigate = useNavigate();
	const { markItems } = useSpotlight();
	// Read from the session's own query, so the dialogs that sit above the signed-in pages use it too.
	const currentUser = useCurrentUser();
	const rootFolderId = currentUser.status === STATUS.signedIn ? currentUser.user.rootFolderId : null;

	function folderAddress(folderId: string): string {
		return folderId === rootFolderId ? ROUTES.home : folderRoute(folderId);
	}

	function showInFolder(item: LocatedItem): void {
		markItems([item.id]);
		void navigate(folderAddress(item.parentId));
	}

	return {
		showInFolder,
		toLocation: (folderId) => ({ label: t('toast.goToFolder'), onAction: () => void navigate(folderAddress(folderId)), isShortcut: true }),
		intoFolder: (folderId) => ({ label: t('toast.openFolder'), onAction: () => void navigate(folderAddress(folderId)), isShortcut: true }),
		intoCollection: (collectionId) => ({
			label: t('toast.openCollection'),
			onAction: () => void navigate(collectionRoute(collectionId)),
			isShortcut: true,
		}),
	};
}
