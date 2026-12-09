import type { TFunction } from 'i18next';
import { FolderOpen, FolderX, ListFilter } from 'lucide-react';
import { useState, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';

import type { NodeId } from '@archeion/shared';

import { useShortcutsSettings } from '@/components/shortcuts/shortcutsContext';
import StateMessage from '@/components/ui/feedback/stateMessage/StateMessage';
import { ROUTES, searchRoute, STATUS } from '@/constants/archeion';
import DetailsPanel from '@/features/details/detailsPanel/DetailsPanel';
import CreateFolderDialog from '@/features/itemDialogs/CreateFolderDialog';
import NodeDialogs from '@/features/itemDialogs/nodeDialogs/NodeDialogs';
import { NodeActionsContext } from '@/features/items/nodeActionsContext';
import BulkBar from '@/features/selection/BulkBar';
import { maxFileSizeOf } from '@/features/uploads/uploadTexts';
import { localeOf } from '@/lib/format/locale';

import DriveItems, { type EmptyState } from '../../driveItems/DriveItems';
import FolderFilterBar from '../FolderFilterBar';
import FolderHeader from '../FolderHeader';
import QuickAccess from '../QuickAccess';
import { useFolderContextMenu } from '../useFolderContextMenu';
import { useFolderPage, type FolderPage } from '../useFolderPage/useFolderPage';
import styles from './FolderView.module.css';
import { useFolderUploads } from './useFolderUploads';
import { useStartWithSamples, type SampleStart } from './useStartWithSamples';

type FolderViewProps = {
	readonly folderId: NodeId;
};

type EmptyInput = {
	readonly page: FolderPage;
	// The filter's text searched in this folder and everything under it, or null with no text.
	readonly searchBelow: (() => void) | null;
	readonly pickFiles: () => void;
	readonly createFolder: () => void;
	readonly openHelp: () => void;
	readonly samples: SampleStart;
	readonly locale: string;
	readonly t: TFunction;
};

export default function FolderView({ folderId }: FolderViewProps): ReactElement {
	const { t, i18n } = useTranslation();
	const page = useFolderPage(folderId);
	const contextMenu = useFolderContextMenu();
	const { fileDrop, pickFiles, pickerRef, onPicked } = useFolderUploads(folderId, page.title);
	const { path, listing, details } = page;
	const isStale = listing.status === STATUS.ready && listing.isStale;
	const { openHelp } = useShortcutsSettings();
	const [isCreatingFolder, setIsCreatingFolder] = useState(false);
	const samples = useStartWithSamples();
	const navigate = useNavigate();
	const filterText = page.folderFilter.text.trim();
	// A filter looks at this folder's own items; the search, at everything under it too.
	const searchBelow = filterText === '' ? null : () => void navigate(searchRoute(filterText, folderId));
	const emptyInput: EmptyInput = {
		page,
		searchBelow,
		pickFiles,
		createFolder: () => setIsCreatingFolder(true),
		openHelp,
		samples,
		locale: localeOf(i18n),
		t,
	};

	return (
		<NodeActionsContext value={page.actions}>
			<>
				<FolderHeader page={page} menuRef={contextMenu.menuRef} />
				{path.status === STATUS.notFound && (
					<StateMessage
						icon={FolderX}
						title={t('folders.notFoundTitle')}
						text={t('folders.notFoundHint')}
						link={{ label: t('notFound.backHome'), to: ROUTES.home }}
					/>
				)}
				{path.status === STATUS.failed && (
					<StateMessage
						tone="alert"
						title={t('states.loadFailed')}
						text={t('states.loadFailedHint')}
						action={{ label: t('session.retry'), onClick: path.retry }}
					/>
				)}
				{path.status === STATUS.ready && (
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
							onContextMenu={contextMenu.onContextMenu}
						>
							{page.bulkBar !== null && <BulkBar {...page.bulkBar} />}
							<FolderFilterBar folderFilter={page.folderFilter} />
							{/* Quick access is the whole drive's: it would only push a narrowed list down. */}
							{page.isRoot && !page.isFiltering && <QuickAccess />}
							<DriveItems
								caption={t('folders.tableCaption', { name: page.title })}
								listing={page.items}
								extraColumns={[]}
								sorting={page.sorting}
								selection={page.selection}
								empty={() => describeEmpty(emptyInput)}
								groupBy={page.groupBy}
							/>
						</div>
						{details.isOpen && <DetailsPanel subject={page.detailsSubject} onClose={details.close} />}
					</div>
				)}
				<NodeDialogs dialog={page.dialog} onClose={page.closeDialog} />
				{isCreatingFolder && <CreateFolderDialog parentId={folderId} onClose={() => setIsCreatingFolder(false)} />}
				<input
					ref={pickerRef}
					type="file"
					multiple
					hidden
					aria-label={t('uploads.chooseInto', { name: page.title })}
					onChange={onPicked}
				/>
			</>
		</NodeActionsContext>
	);
}

// An empty folder offers the first upload; an empty drive, its first steps; one emptied by the
// filter, a way out of it.
function describeEmpty({
	page,
	searchBelow,
	pickFiles,
	createFolder,
	openHelp,
	samples,
	locale,
	t,
}: EmptyInput): EmptyState {
	if (page.isFiltering) {
		const action = { label: t('folders.filter.clear'), onClick: page.folderFilter.clear };
		const moreActions =
			searchBelow === null
				? []
				: [{ label: t('folders.filter.searchBelow', { name: page.title }), onClick: searchBelow }];

		return {
			icon: ListFilter,
			title: t('folders.filter.empty'),
			text: t('folders.filter.emptyHint'),
			action,
			moreActions,
		};
	}

	const maxSize = maxFileSizeOf(locale);

	if (page.isRoot) {
		const moreActions = [
			{ label: t('folders.newFolder'), onClick: createFolder },
			{ label: t('samples.start'), onClick: samples.start, isBusy: samples.isBusy },
			{ label: t('folders.rootEmpty.shortcuts'), onClick: openHelp },
		];

		return {
			icon: FolderOpen,
			title: t('folders.rootEmpty.title'),
			text: t('folders.rootEmpty.text', { maxSize }),
			action: { label: t('uploads.choose'), onClick: pickFiles },
			moreActions,
		};
	}

	return {
		icon: FolderOpen,
		title: t('folders.empty'),
		text: t('folders.emptyHint', { maxSize }),
		action: { label: t('uploads.choose'), onClick: pickFiles },
	};
}
