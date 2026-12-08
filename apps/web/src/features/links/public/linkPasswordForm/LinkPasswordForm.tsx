import { useEffect, useId, useRef, useState, type ChangeEvent, type FormEvent, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import BusyButton from '@/components/ui/BusyButton';
import PasswordInput from '@/components/ui/PasswordInput';
import { STATUS } from '@/constants/archeion';

import styles from './LinkPasswordForm.module.css';

// What went wrong with the last try: the password, or anything else (the network, the server).
export type LinkPasswordError = 'wrongPassword' | 'failed';

type LinkPasswordFormProps = {
	readonly submitLabel: string;
	readonly error: LinkPasswordError | null;
	readonly isBusy: boolean;
	readonly onSubmit: (password: string) => void;
};

/**
 * The password of a public link, asked before anything of what it holds shows. The error reads
 * beside the field, which takes the focus back after a wrong try.
 */
export default function LinkPasswordForm({ submitLabel, error, isBusy, onSubmit }: LinkPasswordFormProps): ReactElement {
	const { t } = useTranslation();
	const fieldId = useId();
	const errorId = useId();
	const inputRef = useRef<HTMLInputElement>(null);
	const [password, setPassword] = useState('');
	const isWrong = error === STATUS.wrongPassword;

	useEffect(() => {
		if (!isWrong) {
			return;
		}

		inputRef.current?.focus();
	}, [isWrong]);

	function handleSubmit(event: FormEvent<HTMLFormElement>): void {
		event.preventDefault();
		onSubmit(password);
	}

	function handleChange(event: ChangeEvent<HTMLInputElement>): void {
		setPassword(event.target.value);
	}

	return (
		<form className={styles.linkPasswordForm} onSubmit={handleSubmit}>
			<div className="field">
				<label htmlFor={fieldId}>{t('shares.public.passwordLabel')}</label>
				<PasswordInput
					ref={inputRef}
					id={fieldId}
					autoComplete="current-password"
					isRequired
					value={password}
					isInvalid={isWrong}
					describedBy={isWrong ? errorId : undefined}
					onChange={handleChange}
				/>
				{isWrong && (
					<p id={errorId} className="error-text">
						{t('shares.public.passwordWrong')}
					</p>
				)}
			</div>
			<BusyButton type="submit" className="button" isBusy={isBusy}>
				{submitLabel}
			</BusyButton>
			{error === STATUS.failed && (
				<p role="alert" className="error-text">
					{t('shares.public.unlockFailed')}
				</p>
			)}
		</form>
	);
}
