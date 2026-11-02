import type { TFunction } from 'i18next';
import { FolderOpen, FolderX, ListFilter } from 'lucide-react';
import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import DetailsPanel from '@/components/details/DetailsPanel/DetailsPanel';
import DriveItems, { type EmptyState } from '@/components/drive/DriveItems/DriveItems';
import NodeDialogs from '@/components/nodeDialogs/NodeDialogs/NodeDialogs';
import BulkBar from '@/components/selection/BulkBar/BulkBar';
import StateMessage from '@/components/ui/StateMessage/StateMessage';
import { ROUTES } from '@/constants/routes';

import FolderFilterBar from '../FolderFilterBar/FolderFilterBar';
import FolderHeader from '../FolderHeader/FolderHeader';
import QuickAccess from '../QuickAccess/QuickAccess';
import { useFolderPage, type FolderPage } from '../useFolderPage/useFolderPage';
import styles from './FolderView.module.css';
import { useFolderUploads } from './useFolderUploads';

type FolderViewProps = {
	readonly folderId: string;
};

type EmptyInput = {
	readonly page: FolderPage;
	readonly pickFiles: () => void;
	readonly t: TFunction;
};

export default function FolderView({ folderId }: FolderViewProps): ReactElement {
	const { t } = useTranslation();
	const page = useFolderPage(folderId);
	const { fileDrop, pickFiles, pickerRef, onPicked } = useFolderUploads(folderId, page.title);
	const { path, listing, details } = page;
	const isStale = listing.status === 'ready' && listing.isStale;
	const emptyInput: EmptyInput = { page, pickFiles, t };

	return (
		<>
			<FolderHeader page={page} />
			{path.status === 'notFound' && (
				<StateMessage
					icon={FolderX}
					title={t('folders.notFoundTitle')}
					text={t('folders.notFoundHint')}
					link={{ label: t('notFound.backHome'), to: ROUTES.home }}
				/>
			)}
			{path.status === 'failed' && (
				<StateMessage
					tone="alert"
					title={t('states.loadFailed')}
					text={t('states.loadFailedHint')}
					action={{ label: t('session.retry'), onClick: path.retry }}
				/>
			)}
			{path.status === 'ready' && (
				<div className="page-body" data-details={details.isOpen ? '' : undefined}>
					<div
						className={styles.dropTarget}
						// The list being replaced stays, dimmed, instead of blinking to a skeleton.
						data-stale={isStale ? '' : undefined}
						aria-busy={isStale}
						data-dragging={fileDrop.isDragging ? '' : undefined}
						onDragEnter={fileDrop.onDragEnter}
						onDragOver={fileDrop.onDragOver}
						onDragLeave={fileDrop.onDragLeave}
						onDrop={fileDrop.onDrop}
					>
						{page.bulkBar !== null && <BulkBar {...page.bulkBar} />}
						<FolderFilterBar folderFilter={page.folderFilter} />
						{/* Quick access is the whole drive's: it would only push a narrowed list down. */}
						{page.isRoot && !page.isFiltering && <QuickAccess actions={page.actions} />}
						<DriveItems
							caption={t('folders.tableCaption', { name: page.title })}
							listing={page.items}
							actions={page.actions}
							extraColumns={[]}
							sorting={page.sorting}
							selection={page.selection}
							empty={describeEmpty(emptyInput)}
							groupBy={page.groupBy}
						/>
					</div>
					{details.isOpen && <DetailsPanel subject={page.detailsSubject} actions={page.actions} onClose={details.close} />}
				</div>
			)}
			<NodeDialogs dialog={page.dialog} onClose={page.closeDialog} />
			<input ref={pickerRef} type="file" multiple hidden onChange={onPicked} />
		</>
	);
}

// An empty folder offers the first upload; one emptied by the filter, a way out of it.
function describeEmpty({ page, pickFiles, t }: EmptyInput): EmptyState {
	if (page.isFiltering) {
		const action = { label: t('folders.filter.clear'), onClick: page.folderFilter.clear };

		return { icon: ListFilter, title: t('folders.filter.empty'), text: t('folders.filter.emptyHint'), action };
	}

	return { icon: FolderOpen, title: t('folders.empty'), text: t('folders.emptyHint'), action: { label: t('uploads.choose'), onClick: pickFiles } };
}
