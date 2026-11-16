import { useId, useState, type FormEvent, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import { MAX_SESSION_LABEL_LENGTH, type SessionId, type SessionLabelRequest } from '@archeion/shared';

import { labelSession } from '@/api/account/sessionApi';
import { QUERY_KEYS } from '@/api/queryKeys';
import { useApiMutation } from '@/api/useApiMutation';
import BusyButton from '@/components/ui/BusyButton';
import Dialog from '@/components/ui/overlays/dialog/Dialog';

type SessionLabelDialogProps = {
	readonly session: { readonly id: SessionId; readonly label: string | null };
	readonly onClose: () => void;
};

type LabelInput = { readonly sessionId: SessionId; readonly request: SessionLabelRequest };

/**
 * A name for a session, only the person's to read; an empty one takes the name away.
 */
export default function SessionLabelDialog({ session, onClose }: SessionLabelDialogProps): ReactElement {
	const { t } = useTranslation();
	const inputId = useId();
	const hintId = useId();
	const [label, setLabel] = useState(session.label ?? '');
	const saving = useApiMutation({ call: saveLabel, invalidates: [QUERY_KEYS.sessions], failureDisplay: 'toast' });

	async function handleSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
		event.preventDefault();

		const trimmed = label.trim();
		const input: LabelInput = { sessionId: session.id, request: { label: trimmed === '' ? null : trimmed } };
		const result = await saving.run(input);

		if (result.ok) {
			onClose();
		}
	}

	return (
		<Dialog title={t('account.sessions.labelDialog.title')} onClose={onClose}>
			<form onSubmit={(event) => void handleSubmit(event)} noValidate>
				<div className="field">
					<label htmlFor={inputId}>{t('account.sessions.labelDialog.field')}</label>
					<input
						id={inputId}
						type="text"
						value={label}
						maxLength={MAX_SESSION_LABEL_LENGTH}
						autoComplete="off"
						aria-describedby={hintId}
						onChange={(event) => setLabel(event.target.value)}
					/>
					<p id={hintId} className="muted">
						{t('account.sessions.labelDialog.hint')}
					</p>
				</div>
				<div className="dialog-actions">
					<button type="button" className="button button-secondary" onClick={onClose}>
						{t('folders.moveDialog.cancel')}
					</button>
					<BusyButton type="submit" className="button" isBusy={saving.isRunning}>
						{t('account.sessions.labelDialog.save')}
					</BusyButton>
				</div>
			</form>
		</Dialog>
	);
}

function saveLabel({ sessionId, request }: LabelInput): ReturnType<typeof labelSession> {
	return labelSession(sessionId, request);
}
