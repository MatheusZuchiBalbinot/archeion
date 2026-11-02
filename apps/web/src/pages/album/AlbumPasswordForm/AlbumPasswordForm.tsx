import { useId, useState, type ChangeEvent, type FormEvent, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import styles from './AlbumPasswordForm.module.css';

type AlbumPasswordFormProps = {
	readonly isWrong: boolean;
	readonly onSubmit: (password: string) => void;
};

// The album's password, with the error beside the field after a wrong one.
export default function AlbumPasswordForm({ isWrong, onSubmit }: AlbumPasswordFormProps): ReactElement {
	const { t } = useTranslation();
	const fieldId = useId();
	const errorId = useId();
	const [password, setPassword] = useState('');

	function handleSubmit(event: FormEvent<HTMLFormElement>): void {
		event.preventDefault();
		onSubmit(password);
	}

	function handleChange(event: ChangeEvent<HTMLInputElement>): void {
		setPassword(event.target.value);
	}

	return (
		<form className={styles.albumPassword} onSubmit={handleSubmit}>
			<div className="field">
				<label htmlFor={fieldId}>{t('shares.public.passwordLabel')}</label>
				<input
					id={fieldId}
					type="password"
					autoComplete="current-password"
					value={password}
					aria-invalid={isWrong || undefined}
					aria-describedby={isWrong ? errorId : undefined}
					onChange={handleChange}
				/>
				{isWrong && (
					<p id={errorId} className="error-text">
						{t('shares.public.passwordWrong')}
					</p>
				)}
			</div>
			<button type="submit" className="button">
				{t('albums.public.open')}
			</button>
		</form>
	);
}
