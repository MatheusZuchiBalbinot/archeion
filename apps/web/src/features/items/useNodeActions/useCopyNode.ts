import { useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';

import { COPY_JOB_STATUS, NODE_KIND, type CopyJob, type CopyJobId, type FolderDto, type NodeCopy, type NodeDto } from '@archeion/shared';

import type { ApiResult } from '@/api/client';
import { copyNode, getCopyJob } from '@/api/drive/copiesApi';
import { driveEvents } from '@/api/drive/driveEventsApi';
import { QUERY_KEYS } from '@/api/queryKeys';
import { useApiMutation, type ApiMutationOptions } from '@/api/useApiMutation';
import { useToast } from '@/components/toast/toastContext';
import { API_ERROR_CODE, FAILURE_DISPLAY } from '@/constants/archeion';
import { whenPageActive } from '@/lib/pageActivity';

// A folder's copy is asked about while its files arrive and the tab shows: at each change the
// drive's stream tells of the job, or after a while without one. Past this many asks the worker is
// stuck, and the files keep arriving without a word.
const MAX_COPY_POLLS = 600;

/**
 * A copy beside the item, as "name (2)". A file's is there at once; a folder's is there at once with
 * its subfolders, its files arriving as they are copied, and a last toast says when all are. A
 * second click while the copy is asked for makes no second copy.
 */
export function useCopyNode(): (node: NodeDto) => void {
	const { t } = useTranslation();
	const queryClient = useQueryClient();
	const { showToast } = useToast();

	const copyOptions: ApiMutationOptions<NodeDto, NodeCopy> = {
		call: copyOf,
		invalidates: [QUERY_KEYS.folders],
		failureDisplay: FAILURE_DISPLAY.toast,
		onResult: (result) => void announce(result),
	};
	const copy = useApiMutation(copyOptions);

	// The rest of the drive (usage, details, views) once the copy is done, not at every poll.
	async function refreshDrive(): Promise<void> {
		await Promise.all([
			queryClient.invalidateQueries({ queryKey: QUERY_KEYS.folders }),
			queryClient.invalidateQueries({ queryKey: QUERY_KEYS.driveWide }),
		]);
	}

	async function announce(result: ApiResult<NodeCopy>): Promise<void> {
		if (!result.ok) {
			return;
		}

		if (result.data.kind === NODE_KIND.file) {
			showToast({ tone: 'success', message: t('copies.toasts.fileCopied', { name: result.data.file.name }) });

			return;
		}

		const { folder, job } = result.data;

		if (job.status === COPY_JOB_STATUS.done) {
			announceDone(folder.name, job);

			return;
		}

		showToast({ tone: 'success', message: t('copies.toasts.folderStarted', { name: folder.name }) });
		await follow(job.id, folder);
	}

	// Until the job is done; each answer brings the files copied since into the copy's listing, and
	// the end refreshes the rest.
	async function follow(jobId: CopyJobId, folder: FolderDto): Promise<void> {
		for (let poll = 0; poll < MAX_COPY_POLLS; poll += 1) {
			await driveEvents.waitForJobChange(jobId);
			await whenPageActive();

			const result = await getCopyJob(jobId);

			// No network for a moment: the next poll waits for it to come back.
			if (!result.ok && result.error === API_ERROR_CODE.network_error) {
				continue;
			}

			if (!result.ok) {
				return;
			}

			if (result.data.status === COPY_JOB_STATUS.done) {
				await refreshDrive();
				announceDone(folder.name, result.data);

				return;
			}

			// A fetch the drive's stream already started for the same files is not started again.
			await queryClient.invalidateQueries({ queryKey: QUERY_KEYS.folderListings(folder.id) }, { cancelRefetch: false });
		}
	}

	function announceDone(name: string, job: CopyJob): void {
		if (job.failedFiles > 0) {
			showToast({ tone: 'error', message: t('copies.toasts.folderPartly', { name, count: job.failedFiles }) });

			return;
		}

		showToast({ tone: 'success', message: t('copies.toasts.folderCopied', { name }) });
	}

	return (node) => void copy.run(node);
}

function copyOf(node: NodeDto): Promise<ApiResult<NodeCopy>> {
	return copyNode(node.id);
}
