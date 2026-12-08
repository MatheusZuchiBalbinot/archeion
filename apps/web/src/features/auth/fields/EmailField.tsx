import { useId, type ChangeEvent, type ReactElement, type Ref } from 'react';

type EmailFieldProps = {
	readonly label: string;
	readonly value: string;
	readonly error: string | null;
	// `username` where a password manager pairs it with the password beside it.
	readonly autoComplete: 'email' | 'username';
	readonly onChange: (value: string) => void;
	readonly ref?: Ref<HTMLInputElement>;
};

/**
 * An address, with what is wrong with it read beside the field.
 */
export default function EmailField({ label, value, error, autoComplete, onChange, ref }: EmailFieldProps): ReactElement {
	const inputId = useId();
	const errorId = useId();
	const hasError = error !== null;

	function handleChange(event: ChangeEvent<HTMLInputElement>): void {
		onChange(event.target.value);
	}

	return (
		<div className="field">
			<label htmlFor={inputId}>{label}</label>
			<input
				ref={ref}
				id={inputId}
				type="email"
				inputMode="email"
				autoComplete={autoComplete}
				spellCheck={false}
				value={value}
				aria-invalid={hasError || undefined}
				aria-describedby={hasError ? errorId : undefined}
				onChange={handleChange}
			/>
			{hasError && (
				<p id={errorId} className="error-text">
					{error}
				</p>
			)}
		</div>
	);
}
