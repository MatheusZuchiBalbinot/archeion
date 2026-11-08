import { useQueryClient } from '@tanstack/react-query';
import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';

import type { FileDto, NodeName } from '@archeion/shared';

import type { ApiResult } from '@/api/client';
import { uploadText } from '@/api/drive/uploadsApi';
import { QUERY_KEYS } from '@/api/queryKeys';
import { folderPreviewRoute, TEXT_FILE_FORMAT } from '@/constants/archeion';
import NameDialog from '@/features/itemDialogs/NameDialog';
import type { TextFileFormat } from '@/features/items/newActionsContext';

type NewTextFileDialogProps = {
	readonly parentId: string;
	readonly format: TextFileFormat;
	readonly onClose: () => void;
};

/**
 * Names a new text file, creates it in the folder open and opens it in the editor. It starts with
 * one line, since the upload refuses an empty file: a title in Markdown, a line break otherwise.
 */
export default function NewTextFileDialog({ parentId, format, onClose }: NewTextFileDialogProps): ReactElement {
	const { t } = useTranslation();
	const navigate = useNavigate();
	const queryClient = useQueryClient();
	const stem = t('newText.defaultName');

	async function handleCreate(name: NodeName): Promise<ApiResult<FileDto>> {
		const text = format === TEXT_FILE_FORMAT.markdown ? `# ${stemOf(name)}\n` : '\n';
		const result = await uploadText({ parentId, name, text, onConflict: 'fail' });

		if (!result.ok) {
			return result;
		}

		await queryClient.invalidateQueries({ queryKey: QUERY_KEYS.folders });
		onClose();
		void navigate(folderPreviewRoute(parentId, result.data.id, true));

		return result;
	}

	return (
		<NameDialog
			title={t(`newText.title.${format}`)}
			submitLabel={t('folders.nameDialog.submitCreate')}
			initialName={`${stem}.${format}`}
			currentName={null}
			selectionEnd={stem.length}
			onSubmit={handleCreate}
			onClose={onClose}
		/>
	);
}

function stemOf(name: string): string {
	const dotIndex = name.lastIndexOf('.');

	return dotIndex > 0 ? name.slice(0, dotIndex) : name;
}
