import type { ReactElement } from 'react';
import { useParams } from 'react-router';

import { nodeIdSchema } from '@archeion/shared';

import NotFoundPage from '@/components/ui/feedback/NotFoundPage';
import { useSignedInUser } from '@/features/session/signedInUser';

import FolderView from '../folderView/FolderView';

// `/` shows the root folder and `/folders/:folderId` any other; a malformed id is a missing page.
export default function FolderPage(): ReactElement {
	const user = useSignedInUser();
	const { folderId: folderParam } = useParams();
	const folderId = folderParam ?? user.rootFolderId;
	const parsedId = nodeIdSchema.safeParse(folderId);

	if (!parsedId.success) {
		return <NotFoundPage />;
	}

	// A new key per folder: moving to another folder starts its view, and its dialogs, from scratch.
	return <FolderView key={parsedId.data} folderId={parsedId.data} />;
}
