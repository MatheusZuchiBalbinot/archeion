import { useEffect, useLayoutEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';

import { useUploads, type UploadDestination } from '@/components/uploads/uploadsContext';
import { pastedFileName } from '@/domain/pastedFileName';

/**
 * Uploads the files pasted on the page (copied in the computer's file manager, or a screenshot)
 * into the folder on screen. A paste into a field stays a paste of text, and an open dialog keeps it.
 */
export function useFilePaste(destination: UploadDestination): void {
	const { t } = useTranslation();
	const { enqueue } = useUploads();

	function upload(files: ReadonlyArray<File>): void {
		const now = new Date();
		const prefix = t('uploads.pastedImage');

		enqueue(
			files.map((file) => renamed(file, pastedFileName(file.name, prefix, now))),
			destination,
		);
	}

	const uploadRef = useRef(upload);

	// The latest folder and language without listening again on every render.
	useLayoutEffect(() => {
		uploadRef.current = upload;
	});

	useEffect(() => {
		function handlePaste(event: ClipboardEvent): void {
			const files = Array.from(event.clipboardData?.files ?? []);
			const isInField = event.target instanceof HTMLElement && event.target.closest('input, textarea, select, [contenteditable="true"]') !== null;
			const isDialogOpen = document.querySelector('dialog[open]') !== null;
			const isForUpload = files.length > 0 && !isInField && !isDialogOpen;

			if (!isForUpload) {
				return;
			}

			event.preventDefault();
			uploadRef.current(files);
		}

		document.addEventListener('paste', handlePaste);

		return () => document.removeEventListener('paste', handlePaste);
	}, []);
}

function renamed(file: File, name: string): File {
	return name === file.name ? file : new File([file], name, { type: file.type, lastModified: file.lastModified });
}
