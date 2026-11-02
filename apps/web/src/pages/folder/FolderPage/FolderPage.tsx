import type { ReactElement } from 'react';
import { useParams } from 'react-router';

import { nodeIdSchema } from '@archeion/shared';

import { useSignedInUser } from '@/components/session/signedInUser/signedInUser';
import NotFoundPage from '@/pages/notFound/NotFoundPage/NotFoundPage';

import FolderView from '../FolderView/FolderView';

// `/` shows the root folder and `/folders/:folderId` any other; a malformed id is a missing page.
export default function FolderPage(): ReactElement {
	const user = useSignedInUser();
	const { folderId: folderParam } = useParams();
	const folderId = folderParam ?? user.rootFolderId;
	const isValidId = nodeIdSchema.safeParse(folderId).success;

	if (!isValidId) {
		return <NotFoundPage />;
	}

	// A new key per folder: moving to another folder starts its view, and its dialogs, from scratch.
	return <FolderView key={folderId} folderId={folderId} />;
}
