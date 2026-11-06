import { useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';

import { NODE_KIND, type NodeDto, type NodeId } from '@archeion/shared';

import { createFolder, listFolderChildren } from '@/api/drive/foldersApi';
import { QUERY_KEYS } from '@/api/queryKeys';
import { useToast } from '@/components/toast/toastContext';
import { API_ERROR_CODE } from '@/constants/archeion';
import { NO_FILTER } from '@/domain/folders/childrenFilter';
import { DEFAULT_ORDER } from '@/domain/folders/childrenOrder';

import { folderKeyOf, planFolderUpload, type RelativeFile } from './domain/folderUploadPlan/folderUploadPlan';
import { useUploads, type UploadDestination } from './uploadsContext';

/**
 * Uploads files that may come in folders (a folder picked or dropped): creates the folders first,
 * parents before children, reusing one that already has the name, then queues each file into its
 * folder. A folder that cannot be made leaves its files out, and a toast says how many.
 */
export function useUploadEntries(): (files: ReadonlyArray<RelativeFile<File>>, destination: UploadDestination) => void {
	const { t } = useTranslation();
	const queryClient = useQueryClient();
	const { showToast } = useToast();
	const { enqueue } = useUploads();

	async function uploadEntries(files: ReadonlyArray<RelativeFile<File>>, destination: UploadDestination): Promise<void> {
		const plan = planFolderUpload(files);
		const made = new Map<string, UploadDestination>([[folderKeyOf([]), destination]]);

		for (const path of plan.folders) {
			const parent = made.get(folderKeyOf(path.slice(0, -1)));
			const name = path.at(-1);

			if (parent === undefined || name === undefined) {
				continue;
			}

			const folderId = await createOrReuseFolder(parent.folderId, name);

			if (folderId !== null) {
				made.set(folderKeyOf(path), { folderId, folderName: name });
			}
		}

		await queryClient.invalidateQueries({ queryKey: QUERY_KEYS.folders });

		let skipped = 0;

		for (const [key, folderFiles] of plan.filesByFolder) {
			const folder = made.get(key);

			if (folder === undefined) {
				skipped += folderFiles.length;
				continue;
			}

			enqueue(folderFiles, folder);
		}

		if (skipped > 0) {
			showToast({ tone: 'error', message: t('uploads.folderFailed', { count: skipped }) });
		}
	}

	return (files, destination) => void uploadEntries(files, destination);
}

// The id of a new folder, or of the one already there with that name; null when neither works.
async function createOrReuseFolder(parentId: NodeId, name: string): Promise<NodeId | null> {
	const created = await createFolder({ parentId, name });

	if (created.ok) {
		return created.data.id;
	}

	if (created.error !== API_ERROR_CODE.name_conflict) {
		return null;
	}

	return findChildFolder(parentId, name);
}

async function findChildFolder(parentId: NodeId, name: string): Promise<NodeId | null> {
	let cursor: string | null = null;

	do {
		const page = await listFolderChildren(parentId, DEFAULT_ORDER, NO_FILTER, cursor);

		if (!page.ok) {
			return null;
		}

		const match = page.data.items.find((node) => isFolderNamed(node, name));

		if (match !== undefined) {
			return match.id;
		}

		cursor = page.data.nextCursor;
	} while (cursor !== null);

	return null;
}

// Names clash ignoring case, as the API decides.
function isFolderNamed(node: NodeDto, name: string): boolean {
	return node.kind === NODE_KIND.folder && node.name.toLowerCase() === name.toLowerCase();
}
