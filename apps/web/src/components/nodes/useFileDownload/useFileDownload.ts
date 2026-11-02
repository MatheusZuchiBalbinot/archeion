import { useTranslation } from 'react-i18next';

import type { FileDto } from '@archeion/shared';

import { getDownloadLink } from '@/api/filesApi';
import { useToast } from '@/components/toast/toastContext/toastContext';
import { navigateTo } from '@/lib/navigation';

import { useRecordFileAccess } from '../useRecordFileAccess/useRecordFileAccess';

/**
 * Asks the API for a short-lived link and follows it: the storage answers with an attachment,
 * so the browser saves the file and stays on the page. The download goes into the file's history.
 */
export function useFileDownload(): (file: FileDto) => void {
	const { t } = useTranslation();
	const { showToast } = useToast();
	const recordAccess = useRecordFileAccess();

	async function download(file: FileDto): Promise<void> {
		const link = await getDownloadLink(file.id);

		if (link.ok && navigateTo(link.data.url)) {
			recordAccess(file.id, 'downloaded');

			return;
		}

		showToast({ tone: 'error', message: t('folders.errors.downloadFailed', { name: file.name }) });
	}

	return (file) => void download(file);
}
