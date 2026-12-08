import { Link2 } from 'lucide-react';
import { useId, useRef, useState, type ChangeEvent, type FormEvent, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import { MIN_SHARE_PASSWORD_LENGTH, SECONDS_PER_HOUR } from '@archeion/shared';

import PasswordInput from '@/components/ui/PasswordInput';
import Select, { type SelectOption } from '@/components/ui/select/Select';
import { ICON_SIZE } from '@/constants/archeion';
import { cx } from '@/lib/cx';
import dialogsStyles from '@/styles/modules/dialogs.module.css';

import styles from './LinkForm.module.css';

// One choice of the link's limit: how many times it may be opened, or how many files it takes.
export type LinkLimitChoice = {
	readonly key: string;
	readonly label: string;
	// Null for no limit of the link's own.
	readonly value: number | null;
};

export type LinkFormValues = {
	readonly expiresInSeconds: number;
	readonly password: string | null;
	readonly limit: number | null;
};

type LinkFormProps = {
	readonly limitLabel: string;
	// The first one is picked at the start. None: the link has no limit of its own, and no field for one.
	readonly limits: ReadonlyArray<LinkLimitChoice>;
	readonly onCreate: (values: LinkFormValues) => Promise<void>;
};

type ExpiryKey = (typeof EXPIRY_KEYS)[number];

const SECONDS_PER_DAY = 24 * SECONDS_PER_HOUR;
// Every link expires: the person picks when, from these.
const EXPIRY_KEYS = ['hour', 'day', 'week', 'month'] as const;
const EXPIRY_SECONDS: Readonly<Record<ExpiryKey, number>> = {
	hour: SECONDS_PER_HOUR,
	day: SECONDS_PER_DAY,
	week: 7 * SECONDS_PER_DAY,
	month: 30 * SECONDS_PER_DAY,
};
const DEFAULT_EXPIRY: ExpiryKey = 'week';

/**
 * A password too short is said beside its field, which takes the focus, before anything is sent.
 */
export default function LinkForm({ limitLabel, limits, onCreate }: LinkFormProps): ReactElement {
	const { t } = useTranslation();
	const expiryLabelId = useId();
	const limitLabelId = useId();
	const passwordId = useId();
	const passwordHintId = useId();
	const [expiry, setExpiry] = useState<ExpiryKey>(DEFAULT_EXPIRY);
	const [limitKey, setLimitKey] = useState(limits[0]?.key ?? '');
	const [password, setPassword] = useState('');
	const [isPasswordShort, setIsPasswordShort] = useState(false);
	const passwordRef = useRef<HTMLInputElement>(null);
	const expiryOptions: ReadonlyArray<SelectOption<ExpiryKey>> = EXPIRY_KEYS.map((key) => ({ value: key, label: t(`shares.dialog.expiry.${key}`) }));
	const limitOptions: ReadonlyArray<SelectOption<string>> = limits.map((choice) => ({ value: choice.key, label: choice.label }));

	function handlePasswordChange(event: ChangeEvent<HTMLInputElement>): void {
		setPassword(event.target.value);
		setIsPasswordShort(false);
	}

	async function handleSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
		event.preventDefault();

		const isShort = password !== '' && password.length < MIN_SHARE_PASSWORD_LENGTH;

		if (isShort) {
			setIsPasswordShort(true);
			// To the field, whose error a screen reader then reads: the button pressed changes nothing.
			passwordRef.current?.focus();

			return;
		}

		const values: LinkFormValues = {
			expiresInSeconds: EXPIRY_SECONDS[expiry],
			password: password === '' ? null : password,
			limit: limits.find((choice) => choice.key === limitKey)?.value ?? null,
		};

		await onCreate(values);
		setPassword('');
	}

	return (
		<form className={dialogsStyles.shareForm} onSubmit={(event) => void handleSubmit(event)}>
			<div className={styles.shareFormRow}>
				<div className="field">
					<span id={expiryLabelId} className="field-label">
						{t('shares.dialog.expiryLabel')}
					</span>
					<Select labelId={expiryLabelId} value={expiry} options={expiryOptions} onChange={setExpiry} />
				</div>
				{limits.length > 0 && (
					<div className="field">
						<span id={limitLabelId} className="field-label">
							{limitLabel}
						</span>
						<Select labelId={limitLabelId} value={limitKey} options={limitOptions} onChange={setLimitKey} />
					</div>
				)}
			</div>
			<div className="field">
				<label htmlFor={passwordId}>{t('shares.dialog.passwordLabel')}</label>
				<PasswordInput
					ref={passwordRef}
					id={passwordId}
					autoComplete="new-password"
					value={password}
					isInvalid={isPasswordShort}
					describedBy={passwordHintId}
					onChange={handlePasswordChange}
				/>
				<p id={passwordHintId} className={isPasswordShort ? 'error-text' : 'field-hint'}>
					{t(isPasswordShort ? 'shares.dialog.passwordShort' : 'shares.dialog.passwordHint', { count: MIN_SHARE_PASSWORD_LENGTH })}
				</p>
			</div>
			<button type="submit" className={cx('button', styles.shareFormSubmit)}>
				<Link2 size={ICON_SIZE.md} aria-hidden="true" />
				{t('shares.dialog.create')}
			</button>
		</form>
	);
}
