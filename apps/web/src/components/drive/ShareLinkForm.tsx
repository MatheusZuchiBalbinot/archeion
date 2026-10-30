import { Link2 } from 'lucide-react';
import { useId, useState, type ChangeEvent, type FormEvent, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import { MIN_SHARE_PASSWORD_LENGTH, type CreateShareLinkRequest } from '@archeion/shared';

import Select, { type SelectOption } from '@/components/ui/Select';

type ShareLinkFormProps = {
	readonly onCreate: (request: CreateShareLinkRequest) => Promise<void>;
};

type ExpiryKey = (typeof EXPIRY_KEYS)[number];

type LimitKey = (typeof LIMIT_KEYS)[number];

const SECONDS_PER_HOUR = 3600;
const SECONDS_PER_DAY = 24 * SECONDS_PER_HOUR;
// Every link expires (PLAN.md, seção 2): the person picks when, from these.
const EXPIRY_KEYS = ['hour', 'day', 'week', 'month'] as const;
const EXPIRY_SECONDS: Readonly<Record<ExpiryKey, number>> = {
	hour: SECONDS_PER_HOUR,
	day: SECONDS_PER_DAY,
	week: 7 * SECONDS_PER_DAY,
	month: 30 * SECONDS_PER_DAY,
};
const DEFAULT_EXPIRY: ExpiryKey = 'week';
// How many times the link may hand out the file; most links need no limit.
const LIMIT_KEYS = ['none', 'one', 'five', 'ten', 'fifty'] as const;
const LIMIT_ACCESSES: Readonly<Record<LimitKey, number | null>> = { none: null, one: 1, five: 5, ten: 10, fifty: 50 };
const ICON_SIZE = 16;

/**
 * The choices of a new link: how long it lasts, how many times it may be opened, and an optional
 * password. A password too short is said beside its field, before anything is sent.
 */
export default function ShareLinkForm({ onCreate }: ShareLinkFormProps): ReactElement {
	const { t } = useTranslation();
	const expiryLabelId = useId();
	const limitLabelId = useId();
	const passwordId = useId();
	const passwordHintId = useId();
	const [expiry, setExpiry] = useState<ExpiryKey>(DEFAULT_EXPIRY);
	const [limit, setLimit] = useState<LimitKey>('none');
	const [password, setPassword] = useState('');
	const [isPasswordShort, setIsPasswordShort] = useState(false);
	const expiryOptions: ReadonlyArray<SelectOption<ExpiryKey>> = EXPIRY_KEYS.map((key) => ({ value: key, label: t(`shares.dialog.expiry.${key}`) }));
	const limitOptions: ReadonlyArray<SelectOption<LimitKey>> = LIMIT_KEYS.map((key) => ({ value: key, label: t(`shares.dialog.limit.${key}`) }));

	function handlePasswordChange(event: ChangeEvent<HTMLInputElement>): void {
		setPassword(event.target.value);
		setIsPasswordShort(false);
	}

	async function handleSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
		event.preventDefault();

		const isShort = password !== '' && password.length < MIN_SHARE_PASSWORD_LENGTH;

		if (isShort) {
			setIsPasswordShort(true);

			return;
		}

		const request: CreateShareLinkRequest = {
			expiresInSeconds: EXPIRY_SECONDS[expiry],
			password: password === '' ? null : password,
			maxAccesses: LIMIT_ACCESSES[limit],
		};

		await onCreate(request);
		setPassword('');
	}

	return (
		<form className="share-form" onSubmit={(event) => void handleSubmit(event)}>
			<div className="share-form-row">
				<div className="field">
					<span id={expiryLabelId} className="field-label">
						{t('shares.dialog.expiryLabel')}
					</span>
					<Select labelId={expiryLabelId} value={expiry} options={expiryOptions} onChange={setExpiry} />
				</div>
				<div className="field">
					<span id={limitLabelId} className="field-label">
						{t('shares.dialog.limitLabel')}
					</span>
					<Select labelId={limitLabelId} value={limit} options={limitOptions} onChange={setLimit} />
				</div>
			</div>
			<div className="field">
				<label htmlFor={passwordId}>{t('shares.dialog.passwordLabel')}</label>
				<input
					id={passwordId}
					type="password"
					autoComplete="new-password"
					value={password}
					aria-invalid={isPasswordShort}
					aria-describedby={passwordHintId}
					onChange={handlePasswordChange}
				/>
				<p id={passwordHintId} className={isPasswordShort ? 'error-text' : 'field-hint'}>
					{t(isPasswordShort ? 'shares.dialog.passwordShort' : 'shares.dialog.passwordHint', { count: MIN_SHARE_PASSWORD_LENGTH })}
				</p>
			</div>
			<button type="submit" className="button share-form-submit">
				<Link2 size={ICON_SIZE} aria-hidden="true" />
				{t('shares.dialog.create')}
			</button>
		</form>
	);
}
