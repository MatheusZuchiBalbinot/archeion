import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import type { FolderDto, NodeName } from '@archeion/shared';

import type { ApiResult } from '@/api/client';
import { useToast } from '@/components/toast/toastContext';
import { useFolderMutations } from '@/features/items/data/useFolderMutations';
import { useGoTo } from '@/features/items/data/useGoTo';

import NameDialog from './NameDialog';

type CreateFolderDialogProps = {
	readonly parentId: string;
	readonly onClose: () => void;
};

export default function CreateFolderDialog({ parentId, onClose }: CreateFolderDialogProps): ReactElement {
	const { t } = useTranslation();
	const { showToast } = useToast();
	const folderMutations = useFolderMutations();
	const goTo = useGoTo();

	async function handleCreate(name: NodeName): Promise<ApiResult<FolderDto>> {
		const result = await folderMutations.create({ parentId, name });

		if (result.ok) {
			onClose();
			showToast({
				tone: 'success',
				message: t('folders.toasts.created', { name: result.data.name }),
				actions: [goTo.intoFolder(result.data.id)],
			});
		}

		return result;
	}

	return (
		<NameDialog
			title={t('folders.nameDialog.createTitle')}
			submitLabel={t('folders.nameDialog.submitCreate')}
			initialName=""
			currentName={null}
			selectionEnd={0}
			onSubmit={handleCreate}
			onClose={onClose}
		/>
	);
}
