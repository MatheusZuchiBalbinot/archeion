import { LockKeyhole } from 'lucide-react';
import { useId, type ChangeEvent, type ReactElement, type Ref } from 'react';
import { useTranslation } from 'react-i18next';

import { ICON_SIZE } from '@/constants/archeion';
import { cx } from '@/lib/cx';

import styles from './SharePasswordField.module.css';

type SharePasswordFieldProps = {
	readonly value: string;
	readonly isWrong: boolean;
	readonly onChange: (value: string) => void;
	// For the focus to come back to it after a wrong password.
	readonly ref: Ref<HTMLInputElement>;
};

export default function SharePasswordField({ value, isWrong, onChange, ref }: SharePasswordFieldProps): ReactElement {
	const { t } = useTranslation();
	const inputId = useId();
	const errorId = useId();

	function handleChange(event: ChangeEvent<HTMLInputElement>): void {
		onChange(event.target.value);
	}

	return (
		<div className={cx('field', styles.sharedPassword)}>
			<label htmlFor={inputId}>
				<LockKeyhole size={ICON_SIZE.md} aria-hidden="true" />
				{t('shares.public.passwordLabel')}
			</label>
			<input
				ref={ref}
				id={inputId}
				type="password"
				autoComplete="current-password"
				required
				value={value}
				aria-invalid={isWrong}
				aria-describedby={isWrong ? errorId : undefined}
				onChange={handleChange}
			/>
			{isWrong && (
				<p id={errorId} className="error-text">
					{t('shares.public.passwordWrong')}
				</p>
			)}
		</div>
	);
}
