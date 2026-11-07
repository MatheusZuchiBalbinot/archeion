import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';

import type { FolderDto, NodeId } from '@archeion/shared';

import { folderRoute, ROUTES } from '@/constants/archeion';
import { isRootFolder } from '@/features/items/folders';
import { useFolderDropTarget } from '@/features/selection/useFolderDropTarget';
import breadcrumbsStyles from '@/styles/modules/breadcrumbs.module.css';

import { GOING_UP_STATE } from './goingUp';

type CrumbLinkProps = {
	readonly folder: FolderDto;
	readonly to: string;
	readonly label: string;
	// The folders before it on the path, so a folder is never dropped into one below it.
	readonly ancestorIds: ReadonlyArray<NodeId>;
};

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

	function ancestorIdsAt(index: number): ReadonlyArray<NodeId> {
		return path.slice(0, index).map((folder) => folder.id);
	}

	function linkOf(folder: FolderDto): string {
		return isRootFolder(folder) ? ROUTES.home : folderRoute(folder.id);
	}

	return (
		<nav aria-label={t('folders.breadcrumbLabel')} className={breadcrumbsStyles.breadcrumbs}>
			<ol>
				{path.map((folder, index) => (
					<li key={folder.id}>
						{index === lastIndex ? (
							<span aria-current="page">{labelOf(folder)}</span>
						) : (
							<CrumbLink folder={folder} to={linkOf(folder)} label={labelOf(folder)} ancestorIds={ancestorIdsAt(index)} />
						)}
					</li>
				))}
			</ol>
		</nav>
	);
}

// A folder above the one on screen: a way back to it, and a place to drop items into it.
function CrumbLink({ folder, to, label, ancestorIds }: CrumbLinkProps): ReactElement {
	const dropTarget = useFolderDropTarget({ id: folder.id, name: label, ancestorIds });

	return (
		<Link to={to} state={GOING_UP_STATE} {...dropTarget}>
			{label}
		</Link>
	);
}
