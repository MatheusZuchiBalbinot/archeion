import { ArrowUp } from 'lucide-react';
import { useId, useState, type ChangeEvent, type FormEvent, type KeyboardEvent, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import { MAX_ASSISTANT_MESSAGE_LENGTH } from '@archeion/shared';

import { useAssistant } from '@/components/assistant/assistantContext/assistantContext';

const SEND_ICON_SIZE = 18;
// Tall enough to read as a place to write, before the box grows with the text.
const TEXTAREA_ROWS = 2;

/**
 * Where the person writes: a box that reads as one, with an example inside while it is empty. Enter
 * sends and Shift+Enter breaks the line, as in any chat; the box grows with the text up to a few
 * lines.
 */
export default function AssistantComposer(): ReactElement {
	const { t } = useTranslation();
	const inputId = useId();
	const hintId = useId();
	const { send, isWaiting } = useAssistant();
	const [text, setText] = useState('');
	const canSend = text.trim() !== '' && !isWaiting;

	function submit(): void {
		if (!canSend) {
			return;
		}

		send(text.trim());
		setText('');
	}

	function handleSubmit(event: FormEvent<HTMLFormElement>): void {
		event.preventDefault();
		submit();
	}

	function handleKeyDown(event: KeyboardEvent<HTMLTextAreaElement>): void {
		const isSendKey = event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing;

		if (!isSendKey) {
			return;
		}

		event.preventDefault();
		submit();
	}

	function handleChange(event: ChangeEvent<HTMLTextAreaElement>): void {
		setText(event.target.value);
	}

	return (
		<form className="assistant-composer" onSubmit={handleSubmit}>
			<label htmlFor={inputId} className="assistant-composer-label">
				{t('assistant.inputLabel')}
			</label>
			<textarea
				id={inputId}
				rows={TEXTAREA_ROWS}
				value={text}
				maxLength={MAX_ASSISTANT_MESSAGE_LENGTH}
				placeholder={t('assistant.inputPlaceholder')}
				aria-describedby={hintId}
				onChange={handleChange}
				onKeyDown={handleKeyDown}
			/>
			<div className="assistant-composer-foot">
				<p id={hintId} className="assistant-composer-hint">
					{t('assistant.inputHint')}
				</p>
				<button
					type="submit"
					className="button assistant-send"
					aria-label={t('assistant.send')}
					data-tooltip={t('assistant.send')}
					disabled={!canSend}
				>
					<ArrowUp size={SEND_ICON_SIZE} aria-hidden="true" />
				</button>
			</div>
		</form>
	);
}
