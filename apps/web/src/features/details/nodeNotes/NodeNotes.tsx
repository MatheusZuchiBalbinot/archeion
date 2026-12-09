import { useQuery } from '@tanstack/react-query';
import { Trash2 } from 'lucide-react';
import { useId, useState, type FormEvent, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import { MAX_NOTE_LENGTH, type NodeId, type NoteDto } from '@archeion/shared';

import { addNote, deleteNote, notesQuery } from '@/api/drive/notesApi';
import { QUERY_KEYS } from '@/api/queryKeys';
import { queryStateOf } from '@/api/queryState';
import { useApiMutation } from '@/api/useApiMutation';
import BusyButton from '@/components/ui/BusyButton';
import InlineStatus from '@/components/ui/feedback/InlineStatus';
import IconButton from '@/components/ui/IconButton';
import ConfirmDialog from '@/components/ui/overlays/confirmDialog/ConfirmDialog';
import { STATUS } from '@/constants/archeion';
import detailsStyles from '@/features/details/details.module.css';
import { dateTimeFormat, localeOf } from '@/lib/format/locale';

import styles from './NodeNotes.module.css';

type NodeNotesProps = {
	readonly nodeId: NodeId;
};

type NoteItemProps = {
	readonly note: NoteDto;
	readonly dateFormat: Intl.DateTimeFormat;
	readonly onDelete: (note: NoteDto) => void;
};

/**
 * Shown as text, never as HTML.
 */
export default function NodeNotes({ nodeId }: NodeNotesProps): ReactElement {
	const { t, i18n } = useTranslation();
	const headingId = useId();
	const fieldId = useId();
	const [text, setText] = useState('');
	const [deleting, setDeleting] = useState<NoteDto | null>(null);
	const notesResult = useQuery(notesQuery(nodeId));
	const notes = queryStateOf(notesResult);
	const invalidates = [QUERY_KEYS.nodeNotes(nodeId)];
	const adding = useApiMutation({
		call: (noteText: string) => addNote(nodeId, noteText),
		invalidates,
		failureDisplay: 'toast',
	});
	const removing = useApiMutation({
		call: (note: NoteDto) => deleteNote(note.id),
		invalidates,
		failureDisplay: 'toast',
	});
	const dateFormat = dateTimeFormat(localeOf(i18n), { dateStyle: 'medium', timeStyle: 'short' });

	async function handleSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
		event.preventDefault();

		if (text.trim() === '') {
			return;
		}

		const result = await adding.run(text);

		if (result.ok) {
			setText('');
		}
	}

	async function confirmDelete(note: NoteDto): Promise<void> {
		await removing.run(note);
		setDeleting(null);
	}

	return (
		<section className={detailsStyles.detailsSharing} aria-labelledby={headingId}>
			<h3 id={headingId} className={detailsStyles.detailsSubtitle}>
				{t('details.notes.title')}
			</h3>
			{notes.status !== STATUS.ready && <InlineStatus state={notes} />}
			{notes.status === STATUS.ready && notes.data.items.length > 0 && (
				<ul className={styles.detailsNotes}>
					{notes.data.items.map((note) => (
						<NoteItem key={note.id} note={note} dateFormat={dateFormat} onDelete={setDeleting} />
					))}
				</ul>
			)}
			<form className={styles.detailsNoteForm} onSubmit={(event) => void handleSubmit(event)}>
				<label htmlFor={fieldId} className="visually-hidden">
					{t('details.notes.label')}
				</label>
				<textarea
					id={fieldId}
					value={text}
					rows={2}
					maxLength={MAX_NOTE_LENGTH}
					placeholder={t('details.notes.placeholder')}
					onChange={(event) => setText(event.target.value)}
				/>
				<BusyButton
					type="submit"
					className="button button-secondary"
					isBusy={adding.isRunning}
					disabled={text.trim() === ''}
				>
					{t('details.notes.add')}
				</BusyButton>
			</form>
			{deleting !== null && (
				<ConfirmDialog
					title={t('details.notes.deleteTitle')}
					confirmLabel={t('details.notes.deleteConfirm')}
					onConfirm={() => confirmDelete(deleting)}
					onClose={() => setDeleting(null)}
				>
					<p className={detailsStyles.detailsSummary}>{deleting.text}</p>
				</ConfirmDialog>
			)}
		</section>
	);
}

function NoteItem({ note, dateFormat, onDelete }: NoteItemProps): ReactElement {
	const { t } = useTranslation();

	return (
		<li className={styles.detailsNote}>
			<p className={detailsStyles.detailsSummary}>{note.text}</p>
			<span className={styles.detailsNoteFoot}>
				<time dateTime={note.createdAt}>{dateFormat.format(new Date(note.createdAt))}</time>
				<IconButton label={t('details.notes.delete')} icon={Trash2} onClick={() => onDelete(note)} />
			</span>
		</li>
	);
}
