import { useQuery } from '@tanstack/react-query';
import { Folder, Save, Wand2 } from 'lucide-react';
import { useId, useState, type ChangeEvent, type FormEvent, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import { MAX_RULE_TEXT_LENGTH, ruleFileTypeSchema, type CreateRuleRequest, type RuleDto, type RuleFileType } from '@archeion/shared';

import { ruleMatchesQuery } from '@/api/account/rulesApi';
import Select, { type SelectOption } from '@/components/ui/select/Select';
import { EMPTY_SUCCESS, ICON_SIZE, TYPE_CHOICE, TYPING_DELAY_MS } from '@/constants/archeion';
import FolderPickerDialog, { type PickedFolder } from '@/features/itemDialogs/folderPickerDialog/FolderPickerDialog';
import { useSignedInUser } from '@/features/session/signedInUser';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { cx } from '@/lib/cx';

import styles from './RuleForm.module.css';

type RuleFormProps = {
	// The rule being edited, or null for a new one.
	readonly editing: RuleDto | null;
	readonly onSubmit: (request: CreateRuleRequest) => Promise<boolean>;
	readonly onCancel: () => void;
};

type TypeChoice = RuleFileType | 'any';

type RuleFormActionsProps = {
	readonly isEditing: boolean;
	readonly canSubmit: boolean;
	readonly onCancel: () => void;
};

/**
 * Makes a rule, or edits one (keeping how many files it moved). My files itself is no
 * destination: that is where the files already land. While typing, it says how many files in My
 * files the rule would match now.
 */
export default function RuleForm({ editing, onSubmit, onCancel }: RuleFormProps): ReactElement {
	const { t } = useTranslation();
	const { rootFolderId } = useSignedInUser();
	const nameId = useId();
	const nameHintId = useId();
	const typeLabelId = useId();
	const destinationLabelId = useId();
	const [words, setWords] = useState(editing?.nameContains ?? '');
	const [type, setType] = useState<TypeChoice>(editing?.fileType ?? 'any');
	const [destination, setDestination] = useState<PickedFolder | null>(editing === null ? null : pickedOf(editing));
	const [isPicking, setIsPicking] = useState(false);
	const typeOptions: ReadonlyArray<SelectOption<TypeChoice>> = (['any', ...ruleFileTypeSchema.options] as const).map((value) => ({
		value,
		label: t(`rules.types.${value}`),
	}));
	const trimmed = words.trim();
	const canSubmit = trimmed !== '' && destination !== null;
	const fileType = type === TYPE_CHOICE.any ? null : type;
	const matchCount = useMatchCount(trimmed, fileType);

	function handleWordsChange(event: ChangeEvent<HTMLInputElement>): void {
		setWords(event.target.value);
	}

	async function handleSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
		event.preventDefault();

		if (!canSubmit) {
			return;
		}

		const isDone = await onSubmit({ nameContains: trimmed, fileType, destinationId: destination.id });

		if (isDone && editing === null) {
			setWords('');
			setType('any');
			setDestination(null);
		}
	}

	// The picker closes on a pick; nothing is sent until the form is.
	function pick(folder: PickedFolder): Promise<typeof EMPTY_SUCCESS> {
		setDestination(folder);
		setIsPicking(false);

		return Promise.resolve(EMPTY_SUCCESS);
	}

	return (
		<form className={cx('card', styles.ruleForm)} onSubmit={(event) => void handleSubmit(event)}>
			<div className="field">
				<label htmlFor={nameId}>{t('rules.nameLabel')}</label>
				<input id={nameId} type="text" maxLength={MAX_RULE_TEXT_LENGTH} value={words} aria-describedby={nameHintId} onChange={handleWordsChange} />
				<p id={nameHintId} className="field-hint">
					{t('rules.nameHint')}
				</p>
				{matchCount !== null && (
					<p className="field-hint" role="status">
						{t('rules.matchesNow', { count: matchCount })}
					</p>
				)}
			</div>
			<div className="field">
				<span id={typeLabelId} className="field-label">
					{t('rules.typeLabel')}
				</span>
				<Select labelId={typeLabelId} value={type} options={typeOptions} onChange={setType} />
			</div>
			<div className="field">
				<span id={destinationLabelId} className="field-label">
					{t('rules.destinationLabel')}
				</span>
				<button
					type="button"
					className={cx('button button-secondary', styles.ruleDestination)}
					aria-describedby={destinationLabelId}
					onClick={() => setIsPicking(true)}
				>
					<Folder size={ICON_SIZE.md} aria-hidden="true" />
					{destination === null ? t('rules.choose') : destination.name}
				</button>
			</div>
			<RuleFormActions isEditing={editing !== null} canSubmit={canSubmit} onCancel={onCancel} />
			{isPicking && (
				<FolderPickerDialog
					title={t('rules.chooseTitle')}
					confirmLabel={t('rules.chooseConfirm')}
					startAt={destination?.id ?? rootFolderId}
					hiddenIds={new Set()}
					isUnchanged={(folderId) => folderId === rootFolderId}
					onPick={pick}
					onClose={() => setIsPicking(false)}
				/>
			)}
		</form>
	);
}

function RuleFormActions({ isEditing, canSubmit, onCancel }: RuleFormActionsProps): ReactElement {
	const { t } = useTranslation();

	if (!isEditing) {
		return (
			<div className={styles.ruleSubmit}>
				<button type="submit" className="button" disabled={!canSubmit}>
					<Wand2 size={ICON_SIZE.md} aria-hidden="true" />
					{t('rules.create')}
				</button>
			</div>
		);
	}

	return (
		<div className={styles.ruleSubmit}>
			<button type="button" className="button button-secondary" onClick={onCancel}>
				{t('rules.cancelEdit')}
			</button>
			<button type="submit" className="button" disabled={!canSubmit}>
				<Save size={ICON_SIZE.md} aria-hidden="true" />
				{t('rules.save')}
			</button>
		</div>
	);
}

// How many files in My files the words would match now, once the typing settles; null until known.
function useMatchCount(words: string, fileType: RuleFileType | null): number | null {
	const settledWords = useDebouncedValue(words, TYPING_DELAY_MS);
	const hasWords = settledWords !== '';
	const matches = useQuery({ ...ruleMatchesQuery(settledWords, fileType), enabled: hasWords });

	if (!hasWords || matches.data?.ok !== true) {
		return null;
	}

	return matches.data.data.count;
}

function pickedOf(rule: RuleDto): PickedFolder {
	return { id: rule.destination.id, name: rule.destination.name, isRoot: rule.destination.isRoot };
}
