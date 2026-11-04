import { Folder } from 'lucide-react';
import { useEffect, useId, useRef, useState, type ChangeEvent, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import type { FolderDto, LocatedNode, NodeDto } from '@archeion/shared';

import type { ApiResult } from '@/api/client';
import { describeApiError } from '@/api/describeApiError';
import { useToast } from '@/components/toast/toastContext';
import BusyButton from '@/components/ui/BusyButton';
import InlineStatus from '@/components/ui/feedback/InlineStatus';
import Dialog from '@/components/ui/overlays/dialog/Dialog';
import { NO_FILTER } from '@/domain/folders/childrenFilter';
import { DEFAULT_ORDER } from '@/domain/folders/childrenOrder';
import itemDialogsStyles from '@/features/itemDialogs/itemDialogs.module.css';
import { useFolderChildren } from '@/features/items/data/useFolderChildren';
import { useFolderPath } from '@/features/items/data/useFolderPath';
import { isRootFolder } from '@/features/items/folders';
import { cx } from '@/lib/cx';
import breadcrumbsStyles from '@/styles/breadcrumbs.module.css';
import dialogsStyles from '@/styles/dialogs.module.css';

import { describeFieldError } from '../folderErrors';
import styles from './FolderPickerDialog.module.css';
import { useFolderSearch, type FolderSearch } from './useFolderSearch';

// The folder picked, with what the picker shows of it.
export type PickedFolder = {
	readonly id: string;
	readonly name: string;
	readonly isRoot: boolean;
};

type FolderPickerDialogProps = {
	readonly title: string;
	readonly confirmLabel: string;
	readonly startAt: string;
	// Folders not offered, such as the ones being moved, so nobody walks into them.
	readonly hiddenIds: ReadonlySet<string>;
	// Where confirming would change nothing, such as the folder the items are in already.
	readonly isUnchanged: (folderId: string) => boolean;
	readonly onPick: (folder: PickedFolder) => Promise<ApiResult<unknown>>;
	readonly onClose: () => void;
};

const FOLDER_ICON_SIZE = 16;

type PickState = { status: 'browsing'; error: string | null } | { status: 'submitting' };

type SearchResultsProps = {
	readonly search: Exclude<FolderSearch, { status: 'idle' }>;
	readonly hiddenIds: ReadonlySet<string>;
	readonly onOpen: (folderId: string) => void;
};

type FoundFolderProps = {
	readonly found: LocatedNode;
	readonly onOpen: (folderId: string) => void;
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
	const { showToast } = useToast();
	const [destinationId, setDestinationId] = useState(startAt);
	const [pickState, setPickState] = useState<PickState>({ status: 'browsing', error: null });
	const [searchText, setSearchText] = useState('');
	const searchId = useId();
	const locationRef = useRef<HTMLParagraphElement>(null);
	const search = useFolderSearch(searchText);
	const path = useFolderPath(destinationId);
	const children = useFolderChildren(destinationId, DEFAULT_ORDER, NO_FILTER);
	const error = pickState.status === 'browsing' ? pickState.error : null;
	const destinationName = path.status === 'ready' ? labelOf(path.folder) : '';
	const destinations = children.status === 'ready' ? children.nodes.filter(isDestination) : [];
	// The folders above the destination: none at the root, and then no navigation to announce.
	const ancestors = path.status === 'ready' ? path.items.slice(0, -1) : [];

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

	function openFolder(folderId: string): void {
		setPickState({ status: 'browsing', error: null });
		setSearchText('');
		setDestinationId(folderId);
	}

	function handleSearchChange(event: ChangeEvent<HTMLInputElement>): void {
		setSearchText(event.target.value);
	}

	function isDestination(candidate: NodeDto): candidate is FolderDto {
		return candidate.kind === 'folder' && !hiddenIds.has(candidate.id);
	}

	async function handlePick(): Promise<void> {
		if (path.status !== 'ready') {
			return;
		}

		setPickState({ status: 'submitting' });

		const folder = path.folder;
		const result = await onPick({ id: folder.id, name: folder.name, isRoot: isRootFolder(folder) });

		if (result.ok) {
			return;
		}

		const fieldError = describeFieldError(result.error, t);

		setPickState({ status: 'browsing', error: fieldError });

		if (fieldError === null) {
			showToast({ tone: 'error', message: describeApiError(result.error, t) });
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
			{ancestors.length > 0 && (
				<nav aria-label={t('folders.moveDialog.pathLabel')} className={cx(breadcrumbsStyles.breadcrumbs, styles.movePath)}>
					<ol>
						{ancestors.map((ancestor) => (
							<li key={ancestor.id}>
								<button type="button" className="button button-quiet" onClick={() => openFolder(ancestor.id)}>
									{labelOf(ancestor)}
								</button>
							</li>
						))}
					</ol>
				</nav>
			)}
			{search.status !== 'idle' && <SearchResults search={search} hiddenIds={hiddenIds} onOpen={openFolder} />}
			{search.status === 'idle' && children.status !== 'ready' && <InlineStatus state={children} />}
			{search.status === 'idle' && children.status === 'ready' && (
				<>
					<ul className={dialogsStyles.dialogList}>
						{destinations.map((child) => (
							<li key={child.id}>
								<button
									type="button"
									className={cx('button button-quiet', itemDialogsStyles.folderChoice)}
									aria-label={t('folders.moveDialog.open', { name: child.name })}
									onClick={() => openFolder(child.id)}
								>
									<Folder size={FOLDER_ICON_SIZE} aria-hidden="true" />
									{child.name}
								</button>
							</li>
						))}
					</ul>
					{destinations.length === 0 && <p className="muted">{t('folders.moveDialog.noSubfolders')}</p>}
					{children.hasMore && (
						<BusyButton className="button button-secondary" isBusy={children.isLoadingMore} onClick={children.loadMore}>
							{t('folders.loadMore')}
						</BusyButton>
					)}
				</>
			)}
			{error !== null && (
				<p role="alert" className="error-text">
					{error}
				</p>
			)}
			<div className="dialog-actions">
				<button type="button" className="button button-secondary" onClick={onClose}>
					{t('folders.moveDialog.cancel')}
				</button>
				<BusyButton
					className="button"
					disabled={isUnchanged(destinationId)}
					isBusy={pickState.status === 'submitting'}
					onClick={() => void handlePick()}
				>
					{confirmLabel}
				</BusyButton>
			</div>
		</Dialog>
	);
}

// The folders found, each with the folder it is in; opening one shows it in the picker, to confirm
// or to go further down.
function SearchResults({ search, hiddenIds, onOpen }: SearchResultsProps): ReactElement {
	const { t } = useTranslation();

	if (search.status !== 'ready') {
		return <InlineStatus state={search} />;
	}

	const folders = search.data.filter((found) => !hiddenIds.has(found.node.id));

	return (
		<>
			<p role="status" className="visually-hidden">
				{t('folders.moveDialog.searchResults', { count: folders.length })}
			</p>
			{folders.length === 0 && <p className="muted">{t('folders.moveDialog.noMatches')}</p>}
			{folders.length > 0 && (
				<ul className={dialogsStyles.dialogList}>
					{folders.map((found) => (
						<li key={found.node.id}>
							<FoundFolder found={found} onOpen={onOpen} />
						</li>
					))}
				</ul>
			)}
		</>
	);
}

function FoundFolder({ found, onOpen }: FoundFolderProps): ReactElement {
	const { t } = useTranslation();
	const where = found.location.isRoot ? t('folders.rootName') : found.location.name;

	return (
		<button
			type="button"
			className={cx('button button-quiet', itemDialogsStyles.folderChoice, itemDialogsStyles.folderFound)}
			aria-label={t('folders.moveDialog.openFound', { name: found.node.name, location: where })}
			onClick={() => onOpen(found.node.id)}
		>
			<Folder size={FOLDER_ICON_SIZE} aria-hidden="true" />
			<span className={itemDialogsStyles.folderFoundName}>{found.node.name}</span>
			<span className={itemDialogsStyles.folderFoundWhere}>{where}</span>
		</button>
	);
}
