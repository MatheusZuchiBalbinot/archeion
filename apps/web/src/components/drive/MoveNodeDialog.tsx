import { Folder } from 'lucide-react';
import { useEffect, useRef, useState, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import type { FolderDto, NodeDto } from '@archeion/shared';

import type { ApiResult } from '@/api/client';
import { useToast } from '@/components/toast/toastContext';
import Dialog from '@/components/ui/Dialog';
import { DEFAULT_ORDER } from '@/domain/childrenOrder';
import { isRootFolder } from '@/domain/folders';
import { useFolderChildren } from '@/hooks/useFolderChildren';
import { useFolderPath } from '@/hooks/useFolderPath';

import { describeActionError, describeFieldError } from './folderErrors';

type MoveNodeDialogProps = {
	// Files and folders, never the root: the root cannot move, so it has no Move button. Several
	// at once when they were selected together, all from the same folder.
	readonly nodes: ReadonlyArray<NodeDto>;
	readonly startAt: string;
	readonly onMove: (destinationId: string) => Promise<ApiResult<unknown>>;
	readonly onClose: () => void;
};

const FOLDER_ICON_SIZE = 16;

type MoveState = { status: 'browsing'; error: string | null } | { status: 'submitting' };

/**
 * Picks a destination by walking the tree inside the dialog: open a subfolder, go back through
 * the path, then "Move here". Only folders are destinations, and the folders being moved are left
 * out, so nobody walks into them.
 */
export default function MoveNodeDialog({ nodes, startAt, onMove, onClose }: MoveNodeDialogProps): ReactElement {
	const { t } = useTranslation();
	const { showToast } = useToast();
	const [destinationId, setDestinationId] = useState(startAt);
	const [moveState, setMoveState] = useState<MoveState>({ status: 'browsing', error: null });
	const locationRef = useRef<HTMLParagraphElement>(null);
	const path = useFolderPath(destinationId);
	const children = useFolderChildren(destinationId, DEFAULT_ORDER);
	const movingIds = new Set(nodes.map((node) => node.id));
	const isCurrentParent = nodes.every((node) => node.parentId === destinationId);
	const [firstNode] = nodes;
	const title =
		nodes.length === 1 && firstNode !== undefined
			? t('folders.moveDialog.title', { name: firstNode.name })
			: t('folders.moveDialog.titleMany', { count: nodes.length });
	const error = moveState.status === 'browsing' ? moveState.error : null;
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
		setMoveState({ status: 'browsing', error: null });
		setDestinationId(folderId);
	}

	function isDestination(candidate: NodeDto): candidate is FolderDto {
		return candidate.kind === 'folder' && !movingIds.has(candidate.id);
	}

	async function handleMove(): Promise<void> {
		setMoveState({ status: 'submitting' });

		const result = await onMove(destinationId);

		if (result.ok) {
			return;
		}

		const fieldError = describeFieldError(result.error, t);

		setMoveState({ status: 'browsing', error: fieldError });

		if (fieldError === null) {
			showToast({ tone: 'error', message: describeActionError(result.error, t) });
		}
	}

	return (
		<Dialog title={title} onClose={onClose}>
			<p ref={locationRef} tabIndex={-1} className="move-location">
				{t('folders.moveDialog.location', { name: destinationName })}
			</p>
			{ancestors.length > 0 && (
				<nav aria-label={t('folders.moveDialog.pathLabel')} className="breadcrumbs move-path">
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
			{children.status === 'loading' && <p role="status">{t('folders.loading')}</p>}
			{children.status === 'failed' && <p role="alert">{t('folders.loadFailed')}</p>}
			{children.status === 'ready' && (
				<>
					<ul className="dialog-list">
						{destinations.map((child) => (
							<li key={child.id}>
								<button
									type="button"
									className="button button-quiet folder-choice"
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
						<button type="button" className="button button-secondary" disabled={children.isLoadingMore} onClick={children.loadMore}>
							{t('folders.loadMore')}
						</button>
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
				<button type="button" className="button" disabled={isCurrentParent || moveState.status === 'submitting'} onClick={() => void handleMove()}>
					{t('folders.moveDialog.submit')}
				</button>
			</div>
		</Dialog>
	);
}
