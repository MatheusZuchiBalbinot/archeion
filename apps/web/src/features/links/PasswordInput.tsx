import { Eye, EyeOff } from 'lucide-react';
import { useState, type ChangeEvent, type ReactElement, type Ref } from 'react';
import { useTranslation } from 'react-i18next';

import IconButton from '@/components/ui/IconButton';

type PasswordInputProps = {
	readonly id: string;
	readonly value: string;
	readonly autoComplete: 'new-password' | 'current-password';
	readonly isRequired?: boolean;
	readonly isInvalid: boolean;
	readonly describedBy: string | undefined;
	readonly onChange: (event: ChangeEvent<HTMLInputElement>) => void;
	readonly ref?: Ref<HTMLInputElement>;
};

/**
 * A link's password, with a toggle that shows it: whoever sets one checks what they will pass on,
 * and whoever opens a link checks what they typed on a phone's keyboard.
 */
export default function PasswordInput({
	id,
	value,
	autoComplete,
	isRequired = false,
	isInvalid,
	describedBy,
	onChange,
	ref,
}: PasswordInputProps): ReactElement {
	const { t } = useTranslation();
	const [isShown, setIsShown] = useState(false);

	return (
		<div className="field-row">
			<input
				ref={ref}
				id={id}
				type={isShown ? 'text' : 'password'}
				autoComplete={autoComplete}
				required={isRequired}
				value={value}
				aria-invalid={isInvalid || undefined}
				aria-describedby={describedBy}
				onChange={onChange}
			/>
			<IconButton label={t('shares.passwordShow')} icon={isShown ? EyeOff : Eye} isPressed={isShown} onClick={() => setIsShown(!isShown)} />
		</div>
	);
}
