import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Trash2 } from 'lucide-react';
import { useId, useState, type FormEvent, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import { MAX_NOTE_LENGTH, type NoteDto } from '@archeion/shared';

import { describeApiError } from '@/api/describeApiError';
import { addNote, deleteNote, listNotes } from '@/api/notesApi';
import { QUERY_KEYS } from '@/api/queryKeys';
import { queryStateOf } from '@/api/queryState';
import { useToast } from '@/components/toast/toastContext/toastContext';
import BusyButton from '@/components/ui/BusyButton/BusyButton';
import ConfirmDialog from '@/components/ui/ConfirmDialog/ConfirmDialog';
import IconButton from '@/components/ui/IconButton/IconButton';
import InlineStatus from '@/components/ui/InlineStatus/InlineStatus';

type NodeNotesProps = {
	readonly nodeId: string;
};

type NoteItemProps = {
	readonly note: NoteDto;
	readonly dateFormat: Intl.DateTimeFormat;
	readonly onDelete: (note: NoteDto) => void;
};

/**
 * What the owner wrote down about an item, for themselves, newest first: a line to add and a way
 * to delete one, which asks first. Shown as text, never as HTML.
 */
export default function NodeNotes({ nodeId }: NodeNotesProps): ReactElement {
	const { t, i18n } = useTranslation();
	const headingId = useId();
	const fieldId = useId();
	const queryClient = useQueryClient();
	const { showToast } = useToast();
	const [text, setText] = useState('');
	const [isSaving, setIsSaving] = useState(false);
	const [deleting, setDeleting] = useState<NoteDto | null>(null);
	const queryKey = QUERY_KEYS.nodeNotes(nodeId);
	const notesQuery = useQuery({ queryKey, queryFn: () => listNotes(nodeId) });
	const notes = queryStateOf(notesQuery);
	const dateFormat = new Intl.DateTimeFormat(i18n.resolvedLanguage ?? i18n.language, { dateStyle: 'medium', timeStyle: 'short' });

	async function handleSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
		event.preventDefault();

		if (text.trim() === '') {
			return;
		}

		setIsSaving(true);

		const result = await addNote(nodeId, text);

		setIsSaving(false);

		if (!result.ok) {
			showToast({ tone: 'error', message: describeApiError(result.error, t) });

			return;
		}

		setText('');
		await queryClient.invalidateQueries({ queryKey });
	}

	async function confirmDelete(note: NoteDto): Promise<void> {
		const result = await deleteNote(note.id);

		setDeleting(null);

		if (!result.ok) {
			showToast({ tone: 'error', message: describeApiError(result.error, t) });

			return;
		}

		await queryClient.invalidateQueries({ queryKey });
	}

	return (
		<section className="details-sharing" aria-labelledby={headingId}>
			<h3 id={headingId} className="details-subtitle">
				{t('details.notes.title')}
			</h3>
			{notes.status !== 'ready' && <InlineStatus state={notes} />}
			{notes.status === 'ready' && notes.data.items.length > 0 && (
				<ul className="details-notes">
					{notes.data.items.map((note) => (
						<NoteItem key={note.id} note={note} dateFormat={dateFormat} onDelete={setDeleting} />
					))}
				</ul>
			)}
			<form className="details-note-form" onSubmit={(event) => void handleSubmit(event)}>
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
				<BusyButton type="submit" className="button button-secondary" isBusy={isSaving} disabled={text.trim() === ''}>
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
					<p className="details-summary">{deleting.text}</p>
				</ConfirmDialog>
			)}
		</section>
	);
}

function NoteItem({ note, dateFormat, onDelete }: NoteItemProps): ReactElement {
	const { t } = useTranslation();

	return (
		<li className="details-note">
			<p className="details-summary">{note.text}</p>
			<span className="details-note-foot">
				<time dateTime={note.createdAt}>{dateFormat.format(new Date(note.createdAt))}</time>
				<IconButton label={t('details.notes.delete')} icon={Trash2} onClick={() => onDelete(note)} />
			</span>
		</li>
	);
}
