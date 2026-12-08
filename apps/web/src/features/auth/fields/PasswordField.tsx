import { useId, type ChangeEvent, type ReactElement, type Ref } from 'react';

import PasswordInput from '@/components/ui/PasswordInput';

type PasswordFieldProps = {
	readonly label: string;
	readonly value: string;
	readonly error: string | null;
	// What a new password needs, read with the field before anything goes wrong.
	readonly hint?: string;
	readonly autoComplete: 'new-password' | 'current-password';
	readonly onChange: (value: string) => void;
	readonly ref?: Ref<HTMLInputElement>;
};

/**
 * A password with the toggle that shows it, its hint, and what is wrong with it beside the field.
 */
export default function PasswordField({ label, value, error, hint, autoComplete, onChange, ref }: PasswordFieldProps): ReactElement {
	const inputId = useId();
	const hintId = useId();
	const errorId = useId();
	const hasError = error !== null;
	const hasHint = hint !== undefined;
	const describedBy = idListOf([hasHint ? hintId : null, hasError ? errorId : null]);

	function handleChange(event: ChangeEvent<HTMLInputElement>): void {
		onChange(event.target.value);
	}

	return (
		<div className="field">
			<label htmlFor={inputId}>{label}</label>
			<PasswordInput
				ref={ref}
				id={inputId}
				autoComplete={autoComplete}
				value={value}
				isInvalid={hasError}
				describedBy={describedBy}
				onChange={handleChange}
			/>
			{hasHint && (
				<p id={hintId} className="field-hint">
					{hint}
				</p>
			)}
			{hasError && (
				<p id={errorId} className="error-text">
					{error}
				</p>
			)}
		</div>
	);
}

// What `aria-describedby` reads, in order; nothing when there is nothing to read.
function idListOf(ids: ReadonlyArray<string | null>): string | undefined {
	const present = ids.filter((id) => id !== null);

	return present.length === 0 ? undefined : present.join(' ');
}
