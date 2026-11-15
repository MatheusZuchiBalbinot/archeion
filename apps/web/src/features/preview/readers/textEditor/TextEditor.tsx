import { Eye, Save } from 'lucide-react';
import { useId, useState, type ChangeEvent, type KeyboardEvent, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import type { FileDto } from '@archeion/shared';

import BusyButton from '@/components/ui/BusyButton';
import { API_ERROR_CODE, ICON_SIZE, KEY, STATUS } from '@/constants/archeion';
import type { ApiErrorCode } from '@/domain/errors/apiErrorCode';

import MarkdownView from '../markdownView/MarkdownView';
import styles from './TextEditor.module.css';
import { useTextSave } from './useTextSave';

type TextEditorProps = {
	readonly file: FileDto;
	readonly initialText: string;
	readonly isMarkdown: boolean;
	readonly onDirtyChange: (isDirty: boolean) => void;
	readonly onSaved: (file: FileDto) => void;
	readonly onCancel: () => void;
};

type SaveState = { readonly status: 'idle' } | { readonly status: 'saving' } | { readonly status: 'failed'; readonly error: ApiErrorCode };

type SaveStatusKey = 'editor.saving' | 'editor.failed' | 'editor.conflict' | 'editor.unsaved' | 'editor.hint';

export default function TextEditor({ file, initialText, isMarkdown, onDirtyChange, onSaved, onCancel }: TextEditorProps): ReactElement {
	const { t } = useTranslation();
	const editorId = useId();
	const statusId = useId();
	const save = useTextSave();
	const [text, setText] = useState(initialText);
	// The version the text was read from, kept while the file prop follows the page's list: a change
	// from elsewhere must make the save fail, not become its base.
	const [baseUpdatedAt] = useState(file.updatedAt);
	const [isPreviewShown, setIsPreviewShown] = useState(isMarkdown);
	const [saveState, setSaveState] = useState<SaveState>({ status: 'idle' });
	const isDirty = text !== initialText;
	const canSave = isDirty && text !== '' && saveState.status !== STATUS.saving;

	function handleChange(event: ChangeEvent<HTMLTextAreaElement>): void {
		setText(event.target.value);
		onDirtyChange(event.target.value !== initialText);
	}

	async function submit(): Promise<void> {
		if (!canSave) {
			return;
		}

		setSaveState({ status: 'saving' });

		const result = await save({ fileId: file.id, baseUpdatedAt, text });

		if (!result.ok) {
			setSaveState({ status: 'failed', error: result.error });

			return;
		}

		onDirtyChange(false);
		onSaved(result.data);
	}

	function handleKeyDown(event: KeyboardEvent<HTMLTextAreaElement>): void {
		const isSaveKey = (event.ctrlKey || event.metaKey) && event.key.toLowerCase() === KEY.save;

		if (!isSaveKey) {
			return;
		}

		event.preventDefault();
		void submit();
	}

	return (
		<div className={styles.textEditor}>
			<div className={styles.textEditorBar}>
				<BusyButton className="button" disabled={!canSave} isBusy={saveState.status === STATUS.saving} onClick={() => void submit()}>
					{saveState.status !== STATUS.saving && <Save size={ICON_SIZE.md} aria-hidden="true" />}
					{t('editor.save')}
				</BusyButton>
				<button type="button" className="button button-secondary" onClick={onCancel}>
					{t('editor.cancel')}
				</button>
				{isMarkdown && (
					<button type="button" className="button button-secondary" aria-pressed={isPreviewShown} onClick={() => setIsPreviewShown(!isPreviewShown)}>
						<Eye size={ICON_SIZE.md} aria-hidden="true" />
						{t('editor.preview')}
					</button>
				)}
				<p id={statusId} className={styles.textEditorStatus} role="status">
					{t(saveStatusKey(saveState, isDirty))}
				</p>
			</div>
			<div className={styles.textEditorPanes} data-split={isPreviewShown ? '' : undefined}>
				<label htmlFor={editorId} className="visually-hidden">
					{t('editor.label', { name: file.name })}
				</label>
				<textarea
					id={editorId}
					className={styles.textEditorInput}
					value={text}
					spellCheck={isMarkdown}
					aria-describedby={statusId}
					onChange={handleChange}
					onKeyDown={handleKeyDown}
				/>
				{isMarkdown && isPreviewShown && (
					<div className={styles.textEditorPreview} aria-label={t('editor.previewLabel')} role="region">
						<MarkdownView text={text} />
					</div>
				)}
			</div>
		</div>
	);
}

function saveStatusKey(state: SaveState, isDirty: boolean): SaveStatusKey {
	if (state.status === STATUS.saving) {
		return 'editor.saving';
	}

	if (state.status === STATUS.failed) {
		return state.error === API_ERROR_CODE.version_conflict ? 'editor.conflict' : 'editor.failed';
	}

	return isDirty ? 'editor.unsaved' : 'editor.hint';
}
