import { Folder, FolderPlus } from 'lucide-react';
import { useEffect, useId, useRef, useState, type ChangeEvent, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import { NODE_KIND, type FolderDto, type NodeDto, type NodeId, type NodeName } from '@archeion/shared';

import type { ApiResult } from '@/api/client';
import BusyButton from '@/components/ui/BusyButton';
import InlineStatus from '@/components/ui/feedback/InlineStatus';
import Dialog from '@/components/ui/overlays/dialog/Dialog';
import { ICON_SIZE, STATUS } from '@/constants/archeion';
import { NO_FILTER } from '@/domain/folders/childrenFilter';
import { DEFAULT_ORDER } from '@/domain/folders/childrenOrder';
import itemDialogsStyles from '@/features/itemDialogs/itemDialogs.module.css';
import { useFolderChildren } from '@/features/items/data/useFolderChildren/useFolderChildren';
import { useFolderMutations } from '@/features/items/data/useFolderMutations';
import { useFolderPath } from '@/features/items/data/useFolderPath';
import { isRootFolder } from '@/features/items/folders';
import { cx } from '@/lib/cx';
import breadcrumbsStyles from '@/styles/modules/breadcrumbs.module.css';
import dialogsStyles from '@/styles/modules/dialogs.module.css';

import FolderSearchResults from '../FolderSearchResults';
import NameDialog from '../NameDialog';
import styles from './FolderPickerDialog.module.css';
import { useFolderPick, type PickedFolder } from './useFolderPick';
import { useFolderSearch } from './useFolderSearch';

type FolderPickerDialogProps = {
	readonly title: string;
	readonly confirmLabel: string;
	readonly startAt: NodeId;
	// Folders not offered, such as the ones being moved, so nobody walks into them.
	readonly hiddenIds: ReadonlySet<string>;
	// Where confirming would change nothing, such as the folder the items are in already.
	readonly isUnchanged: (folderId: NodeId) => boolean;
	readonly onPick: (folder: PickedFolder) => Promise<ApiResult<unknown>>;
	readonly onClose: () => void;
};

type FolderBreadcrumbsProps = {
	readonly ancestors: ReadonlyArray<FolderDto>;
	readonly labelOf: (folder: FolderDto) => string;
	readonly onOpen: (folderId: NodeId) => void;
};

type DestinationListProps = {
	readonly destinations: ReadonlyArray<FolderDto>;
	readonly hasMore: boolean;
	readonly isLoadingMore: boolean;
	readonly onLoadMore: () => void;
	readonly onOpen: (folderId: NodeId) => void;
};

export default function FolderPickerDialog({
	title,
	confirmLabel,
	startAt,
	hiddenIds,
	isUnchanged,
	onPick,
	onClose,
}: FolderPickerDialogProps): ReactElement {
	const { t } = useTranslation();
	const [destinationId, setDestinationId] = useState(startAt);
	const [searchText, setSearchText] = useState('');
	const [isCreating, setIsCreating] = useState(false);
	const folderMutations = useFolderMutations();
	const searchId = useId();
	const locationRef = useRef<HTMLParagraphElement>(null);
	const search = useFolderSearch(searchText);
	const path = useFolderPath(destinationId);
	const children = useFolderChildren(destinationId, DEFAULT_ORDER, NO_FILTER);
	const folderPick = useFolderPick(onPick);
	const destinationName = path.status === STATUS.ready ? labelOf(path.folder) : '';
	const ancestors = path.status === STATUS.ready ? path.items.slice(0, -1) : [];

	// The button that was clicked is gone after opening a folder; focus lands on where the person is now.
	useEffect(() => {
		if (destinationId === startAt) {
			return;
		}

		locationRef.current?.focus();
	}, [destinationId, startAt]);

	function labelOf(candidate: FolderDto): string {
		return isRootFolder(candidate) ? t('folders.rootName') : candidate.name;
	}

	function openFolder(folderId: NodeId): void {
		folderPick.clearError();
		setSearchText('');
		setDestinationId(folderId);
	}

	function handleSearchChange(event: ChangeEvent<HTMLInputElement>): void {
		setSearchText(event.target.value);
	}

	function isDestination(candidate: NodeDto): candidate is FolderDto {
		return candidate.kind === NODE_KIND.folder && !hiddenIds.has(candidate.id);
	}

	// A new folder inside the one shown, opened at once: "move these into a new folder" in one go.
	async function createHere(name: NodeName): Promise<ApiResult<FolderDto>> {
		const result = await folderMutations.create({ parentId: destinationId, name });

		if (result.ok) {
			setIsCreating(false);
			openFolder(result.data.id);
		}

		return result;
	}

	async function handlePick(): Promise<void> {
		if (path.status === STATUS.ready) {
			await folderPick.pick(path.folder);
		}
	}

	return (
		<Dialog title={title} onClose={onClose}>
			<div className={cx('field', styles.folderSearch)}>
				<label htmlFor={searchId}>{t('folders.moveDialog.searchLabel')}</label>
				<input id={searchId} type="search" value={searchText} autoComplete="off" onChange={handleSearchChange} />
			</div>
			<p ref={locationRef} tabIndex={-1} className={styles.moveLocation}>
				{t('folders.moveDialog.location', { name: destinationName })}
			</p>
			<FolderBreadcrumbs ancestors={ancestors} labelOf={labelOf} onOpen={openFolder} />
			{search.status !== STATUS.idle && (
				<FolderSearchResults search={search} hiddenIds={hiddenIds} onOpen={openFolder} />
			)}
			{search.status === STATUS.idle && children.status !== STATUS.ready && <InlineStatus state={children} />}
			{search.status === STATUS.idle && children.status === STATUS.ready && (
				<DestinationList
					destinations={children.items.filter(isDestination)}
					hasMore={children.hasMore}
					isLoadingMore={children.isLoadingMore}
					onLoadMore={children.loadMore}
					onOpen={openFolder}
				/>
			)}
			{folderPick.error !== null && (
				<p role="alert" className="error-text">
					{folderPick.error}
				</p>
			)}
			<div className="dialog-actions">
				<button
					type="button"
					className={cx('button button-quiet', styles.newFolderHere)}
					onClick={() => setIsCreating(true)}
				>
					<FolderPlus size={ICON_SIZE.md} aria-hidden="true" />
					{t('folders.moveDialog.newFolder')}
				</button>
				<button type="button" className="button button-secondary" onClick={onClose}>
					{t('folders.moveDialog.cancel')}
				</button>
				<BusyButton
					className="button"
					disabled={isUnchanged(destinationId)}
					isBusy={folderPick.isSubmitting}
					onClick={() => void handlePick()}
				>
					{confirmLabel}
				</BusyButton>
			</div>
			{isCreating && (
				<NameDialog
					title={t('folders.nameDialog.createTitle')}
					submitLabel={t('folders.nameDialog.submitCreate')}
					initialName=""
					currentName={null}
					selectionEnd={0}
					onSubmit={createHere}
					onClose={() => setIsCreating(false)}
				/>
			)}
		</Dialog>
	);
}

// The folders above the destination: none at the root, and then no navigation to announce.
function FolderBreadcrumbs({ ancestors, labelOf, onOpen }: FolderBreadcrumbsProps): ReactElement | null {
	const { t } = useTranslation();

	if (ancestors.length === 0) {
		return null;
	}

	return (
		<nav aria-label={t('folders.moveDialog.pathLabel')} className={cx(breadcrumbsStyles.breadcrumbs, styles.movePath)}>
			<ol>
				{ancestors.map((ancestor) => (
					<li key={ancestor.id}>
						<button type="button" className="button button-quiet" onClick={() => onOpen(ancestor.id)}>
							{labelOf(ancestor)}
						</button>
					</li>
				))}
			</ol>
		</nav>
	);
}

function DestinationList({
	destinations,
	hasMore,
	isLoadingMore,
	onLoadMore,
	onOpen,
}: DestinationListProps): ReactElement {
	const { t } = useTranslation();

	return (
		<>
			<ul className={dialogsStyles.dialogList}>
				{destinations.map((child) => (
					<li key={child.id}>
						<button
							type="button"
							className={cx('button button-quiet', itemDialogsStyles.folderChoice)}
							aria-label={t('folders.moveDialog.open', { name: child.name })}
							onClick={() => onOpen(child.id)}
						>
							<Folder size={ICON_SIZE.md} aria-hidden="true" />
							{child.name}
						</button>
					</li>
				))}
			</ul>
			{destinations.length === 0 && <p className="muted">{t('folders.moveDialog.noSubfolders')}</p>}
			{hasMore && (
				<BusyButton className="button button-secondary" isBusy={isLoadingMore} onClick={onLoadMore}>
					{t('folders.loadMore')}
				</BusyButton>
			)}
		</>
	);
}
