import { useEffect, useId, useRef, useState } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router';

import { NODE_KIND, type FileDto, type NodeDto } from '@archeion/shared';

import { DIALOG, PREVIEW_EDIT_PARAM, PREVIEW_PARAM } from '@/constants/archeion';

import type { NodeDialog, NodeDialogRequest, PreviewDialog } from './useNodeActions';

export type PageDialogInput = {
	// The items on the page: the preview walks their files.
	readonly items: ReadonlyArray<NodeDto>;
	// Whether a preview in the address with no owner (a reload, a link made elsewhere) is this list's
	// to open. A page with two lists (the search) lets only one of them claim it.
	readonly claimsUnowned: boolean;
};

export type PageDialog = {
	readonly dialog: NodeDialog | null;
	readonly openDialog: (dialog: NodeDialogRequest) => void;
	readonly closeDialog: () => void;
};

type PreviewTarget = { readonly fileId: string; readonly isEditing: boolean };

// Kept in the history entry the preview pushes, so only the list that opened it shows it.
type PreviewState = { readonly previewOwner: string };

/**
 * The dialog of a page that lists items. The preview lives in the address (`?preview=<id>`): opening
 * it pushes a history entry, so the browser's Back (or Android's back gesture) closes it instead of
 * leaving the page, and a reload opens it again. The other dialogs stay in memory.
 */
export function usePageDialog({ items, claimsUnowned }: PageDialogInput): PageDialog {
	const ownerId = useId();
	const navigate = useNavigate();
	const location = useLocation();
	const [searchParams] = useSearchParams();
	const [otherDialog, setOtherDialog] = useState<NodeDialog | null>(null);
	// A file opened from outside the page's list (a search result's folder, a details panel).
	const [unlisted, setUnlisted] = useState<FileDto | null>(null);
	const previewId = searchParams.get(PREVIEW_PARAM);
	// The file whose preview was just asked for. A double click sends its second click before the page
	// draws the first one's preview: asked again, the same file would push a second history entry, and
	// closing it would then take two Escapes or two Backs.
	const requestedPreviewRef = useRef<string | null>(null);
	const owner = previewOwnerOf(location.state);
	const isOwned = owner === null ? claimsUnowned : owner === ownerId;
	const previewTarget: PreviewTarget = { fileId: previewId ?? '', isEditing: searchParams.has(PREVIEW_EDIT_PARAM) };
	const preview = previewId !== null && isOwned ? previewDialogOf(previewTarget, items, unlisted) : null;
	const previewShown = preview === null ? null : { ...preview, onShow: showInPreview };

	useEffect(() => {
		if (previewId === null) {
			requestedPreviewRef.current = null;
		}
	}, [previewId]);

	// The file on screen in the preview, kept in the address in place (not a new history entry).
	function showInPreview(fileId: string): void {
		const next = new URLSearchParams(searchParams);

		next.set(PREVIEW_PARAM, fileId);
		next.delete(PREVIEW_EDIT_PARAM);
		void navigate({ search: next.toString() }, { replace: true, state: location.state });
	}

	function openDialog(dialog: NodeDialogRequest): void {
		if (dialog.type !== DIALOG.preview) {
			setOtherDialog(dialog);

			return;
		}

		const file = dialog.files[dialog.startIndex];

		if (file === undefined) {
			return;
		}

		const isAlreadyOpen = requestedPreviewRef.current === file.id || previewId === file.id;

		if (isAlreadyOpen) {
			return;
		}

		requestedPreviewRef.current = file.id;

		const isListed = items.some((item) => item.id === file.id);
		const next = new URLSearchParams(searchParams);
		const state: PreviewState = { previewOwner: ownerId };

		next.set(PREVIEW_PARAM, file.id);
		next.delete(PREVIEW_EDIT_PARAM);
		setUnlisted(isListed ? null : file);
		void navigate({ search: next.toString() }, { state });
	}

	// The dialog on top: one opened from the preview (rename, share) gives the preview back.
	function closeDialog(): void {
		if (otherDialog !== null || preview === null) {
			setOtherDialog(null);

			return;
		}

		// Opened here: going back removes the entry it pushed. Arrived with it (a reload, a link):
		// the address loses the preview in place.
		if (owner === ownerId) {
			void navigate(-1);

			return;
		}

		const next = new URLSearchParams(searchParams);

		next.delete(PREVIEW_PARAM);
		next.delete(PREVIEW_EDIT_PARAM);
		void navigate({ search: next.toString() }, { replace: true });
	}

	return { dialog: otherDialog ?? previewShown, openDialog, closeDialog };
}

function previewDialogOf(
	{ fileId, isEditing }: PreviewTarget,
	items: ReadonlyArray<NodeDto>,
	unlisted: FileDto | null,
): Omit<PreviewDialog, 'onShow'> | null {
	const files = items.filter(isFile);
	const startIndex = files.findIndex((file) => file.id === fileId);

	if (startIndex !== -1) {
		return { type: 'preview', files, startIndex, isEditing };
	}

	if (unlisted?.id === fileId) {
		return { type: 'preview', files: [unlisted], startIndex: 0, isEditing };
	}

	return null;
}

function previewOwnerOf(state: unknown): string | null {
	if (typeof state !== 'object' || state === null || !('previewOwner' in state) || typeof state.previewOwner !== 'string') {
		return null;
	}

	return state.previewOwner;
}

function isFile(node: NodeDto): node is FileDto {
	return node.kind === NODE_KIND.file;
}
