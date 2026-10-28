import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';

import type { FolderDto } from '@archeion/shared';

import { folderRoute, ROUTES } from '@/app/routes';
import { isRootFolder } from '@/domain/folders';

type FolderBreadcrumbsProps = {
	// From the root down to the current folder.
	readonly path: ReadonlyArray<FolderDto>;
};

export default function FolderBreadcrumbs({ path }: FolderBreadcrumbsProps): ReactElement {
	const { t } = useTranslation();
	const lastIndex = path.length - 1;

	function labelOf(folder: FolderDto): string {
		return isRootFolder(folder) ? t('folders.rootName') : folder.name;
	}

	function linkOf(folder: FolderDto): string {
		return isRootFolder(folder) ? ROUTES.home : folderRoute(folder.id);
	}

	return (
		<nav aria-label={t('folders.breadcrumbLabel')} className="breadcrumbs">
			<ol>
				{path.map((folder, index) => (
					<li key={folder.id}>
						{index === lastIndex ? <span aria-current="page">{labelOf(folder)}</span> : <Link to={linkOf(folder)}>{labelOf(folder)}</Link>}
					</li>
				))}
			</ol>
		</nav>
	);
}
