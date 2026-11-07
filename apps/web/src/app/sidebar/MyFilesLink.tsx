import { FolderClosed } from 'lucide-react';
import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useMatch } from 'react-router';

import type { NodeId } from '@archeion/shared';

import { ICON_SIZE, ROUTES } from '@/constants/archeion';
import { useFolderDropTarget } from '@/features/selection/useFolderDropTarget';

type MyFilesLinkProps = {
	readonly rootFolderId: NodeId;
};

/**
 * The way into the drive: its folders are walked from the page itself, beside their files. It
 * stays current inside any folder, which is part of My files, and takes items dropped on it into
 * the root.
 */
export default function MyFilesLink({ rootFolderId }: MyFilesLinkProps): ReactElement {
	const { t } = useTranslation();
	const isAtRoot = useMatch(ROUTES.home) !== null;
	const isInFolder = useMatch(ROUTES.folder) !== null;
	const isCurrent = isAtRoot || isInFolder;
	const dropTarget = useFolderDropTarget({ id: rootFolderId, name: t('folders.rootName'), ancestorIds: [] });

	return (
		<li>
			<Link to={ROUTES.home} aria-current={isCurrent ? 'page' : undefined} {...dropTarget}>
				<FolderClosed size={ICON_SIZE.md} aria-hidden="true" />
				{t('folders.rootName')}
			</Link>
		</li>
	);
}
