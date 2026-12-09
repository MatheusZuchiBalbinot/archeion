import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import type { FileDto } from '@archeion/shared';

import { STATUS } from '@/constants/archeion';
import { cx } from '@/lib/cx';
import previewStyles from '@/styles/modules/preview.module.css';

import { previewSourceOf } from '../previewSource';
import { TEXT_PREVIEW_MAX_BYTES, useFileText } from '../useFileContent';
import TextEditor from './textEditor/TextEditor';

type FileEditorProps = {
	readonly file: FileDto;
	readonly isMarkdown: boolean;
	readonly onDirtyChange: (isDirty: boolean) => void;
	readonly onSaved: (file: FileDto) => void;
	readonly onCancel: () => void;
};

// The editor once the file's text is in: the same text the preview read, from its cache.
export default function FileEditor({
	file,
	isMarkdown,
	onDirtyChange,
	onSaved,
	onCancel,
}: FileEditorProps): ReactElement {
	const { t } = useTranslation();
	const content = useFileText(previewSourceOf(file), TEXT_PREVIEW_MAX_BYTES);

	if (content.status !== STATUS.ready) {
		return (
			<p role="status" data-preview-stage className={cx(previewStyles.previewStage, previewStyles.previewNote)}>
				{content.status === STATUS.loading ? t('folders.loading') : t('editor.cannotOpen')}
			</p>
		);
	}

	return (
		<TextEditor
			file={file}
			initialText={content.content}
			isMarkdown={isMarkdown}
			onDirtyChange={onDirtyChange}
			onSaved={onSaved}
			onCancel={onCancel}
		/>
	);
}
