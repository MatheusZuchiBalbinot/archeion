import { Eye, Save } from 'lucide-react';
import { useId, useMemo, useState, type ChangeEvent, type KeyboardEvent, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import type { FileDto } from '@archeion/shared';

import type { ApiErrorCode } from '@/api/client';
import BusyButton from '@/components/ui/BusyButton';
import { parseMarkdown } from '@/domain/preview/markdown';

import MarkdownView from './MarkdownView';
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

const ICON_SIZE = 16;

type SaveStatusKey = 'editor.saving' | 'editor.failed' | 'editor.unsaved' | 'editor.hint';

/**
 * The file's text, to change in place. A Markdown file can show its preview beside the text as it
 * is typed. Saving makes the text the file's new content and keeps the old one as a version;
 * Ctrl+S saves too.
 */
export default function TextEditor({ file, initialText, isMarkdown, onDirtyChange, onSaved, onCancel }: TextEditorProps): ReactElement {
	const { t } = useTranslation();
	const editorId = useId();
	const statusId = useId();
	const save = useTextSave();
	const [text, setText] = useState(initialText);
	const [isPreviewShown, setIsPreviewShown] = useState(isMarkdown);
	const [saveState, setSaveState] = useState<SaveState>({ status: 'idle' });
	const blocks = useMemo(() => (isMarkdown && isPreviewShown ? parseMarkdown(text) : []), [isMarkdown, isPreviewShown, text]);
	const isDirty = text !== initialText;
	const canSave = isDirty && text !== '' && saveState.status !== 'saving';

	function handleChange(event: ChangeEvent<HTMLTextAreaElement>): void {
		setText(event.target.value);
		onDirtyChange(event.target.value !== initialText);
	}

	async function submit(): Promise<void> {
		if (!canSave) {
			return;
		}

		setSaveState({ status: 'saving' });

		const result = await save(file, text);

		if (!result.ok) {
			setSaveState({ status: 'failed', error: result.error });

			return;
		}

		onDirtyChange(false);
		onSaved(result.data);
	}

	function handleKeyDown(event: KeyboardEvent<HTMLTextAreaElement>): void {
		const isSaveKey = (event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's';

		if (!isSaveKey) {
			return;
		}

		event.preventDefault();
		void submit();
	}

	return (
		<div className="text-editor">
			<div className="text-editor-bar">
				<BusyButton className="button" disabled={!canSave} isBusy={saveState.status === 'saving'} onClick={() => void submit()}>
					{saveState.status !== 'saving' && <Save size={ICON_SIZE} aria-hidden="true" />}
					{t('editor.save')}
				</BusyButton>
				<button type="button" className="button button-secondary" onClick={onCancel}>
					{t('editor.cancel')}
				</button>
				{isMarkdown && (
					<button type="button" className="button button-secondary" aria-pressed={isPreviewShown} onClick={() => setIsPreviewShown(!isPreviewShown)}>
						<Eye size={ICON_SIZE} aria-hidden="true" />
						{t('editor.preview')}
					</button>
				)}
				<p id={statusId} className="text-editor-status" role="status">
					{t(saveStatusKey(saveState, isDirty))}
				</p>
			</div>
			<div className="text-editor-panes" data-split={isPreviewShown ? '' : undefined}>
				<label htmlFor={editorId} className="visually-hidden">
					{t('editor.label', { name: file.name })}
				</label>
				<textarea
					id={editorId}
					className="text-editor-input"
					value={text}
					spellCheck={isMarkdown}
					aria-describedby={statusId}
					onChange={handleChange}
					onKeyDown={handleKeyDown}
				/>
				{isMarkdown && isPreviewShown && (
					<div className="text-editor-preview" aria-label={t('editor.previewLabel')} role="region">
						<MarkdownView blocks={blocks} />
					</div>
				)}
			</div>
		</div>
	);
}

function saveStatusKey(state: SaveState, isDirty: boolean): SaveStatusKey {
	if (state.status === 'saving') {
		return 'editor.saving';
	}

	if (state.status === 'failed') {
		return 'editor.failed';
	}

	return isDirty ? 'editor.unsaved' : 'editor.hint';
}
