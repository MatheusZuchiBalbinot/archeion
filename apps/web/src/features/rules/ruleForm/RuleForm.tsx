import { Folder, Wand2 } from 'lucide-react';
import { useId, useState, type ChangeEvent, type FormEvent, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import { MAX_RULE_TEXT_LENGTH, ruleFileTypeSchema, type CreateRuleRequest, type RuleFileType } from '@archeion/shared';

import Select, { type SelectOption } from '@/components/ui/select/Select';
import { EMPTY_SUCCESS, ICON_SIZE, TYPE_CHOICE } from '@/constants/archeion';
import FolderPickerDialog, { type PickedFolder } from '@/features/itemDialogs/folderPickerDialog/FolderPickerDialog';
import { useSignedInUser } from '@/features/session/signedInUser';
import { cx } from '@/lib/cx';

import styles from './RuleForm.module.css';

type RuleFormProps = {
	readonly onCreate: (request: CreateRuleRequest) => Promise<boolean>;
};

type TypeChoice = RuleFileType | 'any';

/**
 * My files itself is no destination: that is where the files already land.
 */
export default function RuleForm({ onCreate }: RuleFormProps): ReactElement {
	const { t } = useTranslation();
	const { rootFolderId } = useSignedInUser();
	const nameId = useId();
	const nameHintId = useId();
	const typeLabelId = useId();
	const destinationLabelId = useId();
	const [words, setWords] = useState('');
	const [type, setType] = useState<TypeChoice>('any');
	const [destination, setDestination] = useState<PickedFolder | null>(null);
	const [isPicking, setIsPicking] = useState(false);
	const typeOptions: ReadonlyArray<SelectOption<TypeChoice>> = (['any', ...ruleFileTypeSchema.options] as const).map((value) => ({
		value,
		label: t(`rules.types.${value}`),
	}));
	const canCreate = words.trim() !== '' && destination !== null;

	function handleWordsChange(event: ChangeEvent<HTMLInputElement>): void {
		setWords(event.target.value);
	}

	async function handleSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
		event.preventDefault();

		if (!canCreate) {
			return;
		}

		const isCreated = await onCreate({ nameContains: words.trim(), fileType: type === TYPE_CHOICE.any ? null : type, destinationId: destination.id });

		if (isCreated) {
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
			<button type="submit" className={cx('button', styles.ruleSubmit)} disabled={!canCreate}>
				<Wand2 size={ICON_SIZE.md} aria-hidden="true" />
				{t('rules.create')}
			</button>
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
