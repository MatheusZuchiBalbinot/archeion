import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';

import type { FileDto, FileVersionDto, FileVersionList } from '@archeion/shared';

import { QUERY_KEYS } from '@/api/queryKeys';
import { queryStateOf, type QueryState } from '@/api/queryState';
import { deleteFileVersion, getVersionDownloadLink, listFileVersions, restoreFileVersion } from '@/api/versionsApi';
import { useToast } from '@/components/toast/toastContext/toastContext';
import { navigateTo } from '@/lib/navigation';

export type FileVersions = {
	readonly versions: QueryState<FileVersionList>;
	readonly download: (version: FileVersionDto) => void;
	readonly restore: (version: FileVersionDto) => void;
	readonly remove: (version: FileVersionDto) => Promise<void>;
};

/**
 * The earlier contents of a file and what can be done with each. Under the `folders` key: a new
 * version uploaded anywhere lists here, and a restore refreshes the file everywhere.
 */
export function useFileVersions(file: FileDto, formatDate: (iso: string) => string): FileVersions {
	const { t } = useTranslation();
	const { showToast } = useToast();
	const queryClient = useQueryClient();
	const query = useQuery({ queryKey: QUERY_KEYS.versions(file.id), queryFn: () => listFileVersions(file.id) });
	const versions = queryStateOf(query);

	function showFailure(): void {
		showToast({ tone: 'error', message: t('details.versions.failed') });
	}

	async function download(version: FileVersionDto): Promise<void> {
		const link = await getVersionDownloadLink(file.id, version.id);

		if (link.ok && navigateTo(link.data.url)) {
			return;
		}

		showFailure();
	}

	async function restore(version: FileVersionDto): Promise<void> {
		const result = await restoreFileVersion(file.id, version.id);

		if (!result.ok) {
			showFailure();

			return;
		}

		await queryClient.invalidateQueries({ queryKey: QUERY_KEYS.folders });
		showToast({ tone: 'success', message: t('details.versions.restored', { date: formatDate(version.createdAt), name: file.name }) });
	}

	async function remove(version: FileVersionDto): Promise<void> {
		const result = await deleteFileVersion(file.id, version.id);

		if (!result.ok) {
			showFailure();

			return;
		}

		await queryClient.invalidateQueries({ queryKey: QUERY_KEYS.folders });
		showToast({ tone: 'success', message: t('details.versions.deleted') });
	}

	return { versions, download: (version) => void download(version), restore: (version) => void restore(version), remove };
}
