import { Eye, Save } from 'lucide-react';
import { useEffect, useId, useState, type ChangeEvent, type KeyboardEvent, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import type { FileDto } from '@archeion/shared';

import type { MutationState } from '@/api/useApiMutation';
import BusyButton from '@/components/ui/BusyButton';
import { API_ERROR_CODE, ICON_SIZE, KEY, STATUS } from '@/constants/archeion';

import MarkdownView from '../markdownView/MarkdownView';
import { forgetTextDraft, readTextDraft } from './textDraft';
import styles from './TextEditor.module.css';
import { useDraftOnSessionEnd } from './useDraftOnSessionEnd';
import { useTextSave } from './useTextSave';

type TextEditorProps = {
	readonly file: FileDto;
	readonly initialText: string;
	readonly isMarkdown: boolean;
	readonly onDirtyChange: (isDirty: boolean) => void;
	readonly onSaved: (file: FileDto) => void;
	readonly onCancel: () => void;
};

type SaveStatusKey =
	'editor.saving' | 'editor.failed' | 'editor.conflict' | 'editor.restored' | 'editor.unsaved' | 'editor.hint';

type SaveStatusInput = {
	readonly state: MutationState;
	readonly isDirty: boolean;
	readonly isRestored: boolean;
};

export default function TextEditor({
	file,
	initialText,
	isMarkdown,
	onDirtyChange,
	onSaved,
	onCancel,
}: TextEditorProps): ReactElement {
	const { t } = useTranslation();
	const editorId = useId();
	const statusId = useId();
	const save = useTextSave();
	// What a session that ended here left unsaved, read once: it comes back with the version it was
	// written over, so a change made meanwhile still makes the save fail.
	const [draft] = useState(() => readTextDraft(file.id));
	const [text, setText] = useState(draft?.text ?? initialText);
	// The version the text was read from, kept while the file prop follows the page's list: a change
	// from elsewhere must make the save fail, not become its base.
	const [baseUpdatedAt] = useState(draft?.baseUpdatedAt ?? file.updatedAt);
	const [isPreviewShown, setIsPreviewShown] = useState(isMarkdown);
	const isDirty = text !== initialText;
	const canSave = isDirty && text !== '' && !save.isRunning;

	useDraftOnSessionEnd({ fileId: file.id, baseUpdatedAt, text }, isDirty);

	// Given back once: from here the editor holds the text, and the guard asks before it is lost.
	useEffect(() => {
		if (draft === null) {
			return;
		}

		forgetTextDraft();
		onDirtyChange(draft.text !== initialText);
	}, [draft, initialText, onDirtyChange]);

	function handleChange(event: ChangeEvent<HTMLTextAreaElement>): void {
		setText(event.target.value);
		onDirtyChange(event.target.value !== initialText);
	}

	async function submit(): Promise<void> {
		if (!canSave) {
			return;
		}

		const result = await save.run({ fileId: file.id, baseUpdatedAt, text });

		if (!result.ok) {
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
				<BusyButton className="button" disabled={!canSave} isBusy={save.isRunning} onClick={() => void submit()}>
					{!save.isRunning && <Save size={ICON_SIZE.md} aria-hidden="true" />}
					{t('editor.save')}
				</BusyButton>
				<button type="button" className="button button-secondary" onClick={onCancel}>
					{t('editor.cancel')}
				</button>
				{isMarkdown && (
					<button
						type="button"
						className="button button-secondary"
						aria-pressed={isPreviewShown}
						onClick={() => setIsPreviewShown(!isPreviewShown)}
					>
						<Eye size={ICON_SIZE.md} aria-hidden="true" />
						{t('editor.preview')}
					</button>
				)}
				<p id={statusId} className={styles.textEditorStatus} role="status">
					{t(saveStatusKey({ state: save.state, isDirty, isRestored: draft !== null }))}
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

function saveStatusKey({ state, isDirty, isRestored }: SaveStatusInput): SaveStatusKey {
	if (state.status === STATUS.running) {
		return 'editor.saving';
	}

	if (state.status === STATUS.failed) {
		return state.code === API_ERROR_CODE.version_conflict ? 'editor.conflict' : 'editor.failed';
	}

	if (!isDirty) {
		return 'editor.hint';
	}

	return isRestored ? 'editor.restored' : 'editor.unsaved';
}
