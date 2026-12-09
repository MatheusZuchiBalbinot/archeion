import { useQueryClient } from '@tanstack/react-query';
import { LogIn } from 'lucide-react';
import { useRef, useState, type FormEvent, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';

import { signIn } from '@/api/account/authApi';
import { describeApiError } from '@/api/describeApiError';
import { QUERY_KEYS } from '@/api/queryKeys';
import BusyButton from '@/components/ui/BusyButton';
import { API_ERROR_CODE, ICON_SIZE, ROUTES, STATUS } from '@/constants/archeion';
import type { ApiErrorCode } from '@/domain/apiErrorCode';
import { cx } from '@/lib/cx';

import { emailProblemOf } from './domain/credentialChecks/credentialChecks';
import { emailErrorText } from './fields/credentialErrors';
import EmailField from './fields/EmailField';
import PasswordField from './fields/PasswordField';
import authStyles from './auth.module.css';

type SignInFormProps = {
	readonly initialEmail: string;
};

type EditingState = {
	readonly status: 'editing';
	readonly emailError: string | null;
	readonly passwordError: string | null;
	readonly failure: string | null;
};

type FormState = EditingState | { readonly status: 'submitting' };

const EDITING: EditingState = { status: 'editing', emailError: null, passwordError: null, failure: null };

/**
 * A wrong email or password reads the same, as the API answers: the page never tells whether an address has an account.
 * Once the session is set, asking who is there again is what takes the page on.
 */
export default function SignInForm({ initialEmail }: SignInFormProps): ReactElement {
	const { t } = useTranslation();
	const queryClient = useQueryClient();
	const emailRef = useRef<HTMLInputElement>(null);
	const passwordRef = useRef<HTMLInputElement>(null);
	const [email, setEmail] = useState(initialEmail);
	const [password, setPassword] = useState('');
	const [formState, setFormState] = useState<FormState>(EDITING);
	const editing = formState.status === STATUS.editing ? formState : EDITING;

	async function handleSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
		event.preventDefault();

		const emailError = emailErrorText(emailProblemOf(email), t);
		const passwordError = password === '' ? t('auth.passwordMissing') : null;

		if (emailError !== null || passwordError !== null) {
			setFormState({ ...EDITING, emailError, passwordError });
			(emailError === null ? passwordRef : emailRef).current?.focus();

			return;
		}

		setFormState({ status: 'submitting' });

		const result = await signIn({ email: email.trim(), password });

		if (result.ok) {
			await queryClient.invalidateQueries({ queryKey: QUERY_KEYS.me });

			return;
		}

		setPassword('');
		setFormState({ ...EDITING, failure: failureText(result.error) });
		passwordRef.current?.focus();
	}

	function failureText(error: ApiErrorCode): string {
		if (error === API_ERROR_CODE.invalid_credentials) {
			return t('signIn.wrongCredentials');
		}

		return describeApiError(error, t);
	}

	return (
		<form className={authStyles.authForm} onSubmit={(event) => void handleSubmit(event)} noValidate>
			<EmailField
				ref={emailRef}
				label={t('auth.email')}
				value={email}
				error={editing.emailError}
				autoComplete="username"
				onChange={setEmail}
			/>
			<PasswordField
				ref={passwordRef}
				label={t('auth.password')}
				value={password}
				error={editing.passwordError}
				autoComplete="current-password"
				onChange={setPassword}
			/>
			<Link className={authStyles.authForgot} to={ROUTES.forgotPassword}>
				{t('signIn.forgotPassword')}
			</Link>
			{editing.failure !== null && (
				<p role="alert" className="error-text">
					{editing.failure}
				</p>
			)}
			<BusyButton
				type="submit"
				className={cx('button', 'button-large', authStyles.authSubmit)}
				isBusy={formState.status === STATUS.submitting}
			>
				<LogIn size={ICON_SIZE.mdPlus} aria-hidden="true" />
				{formState.status === STATUS.submitting ? t('signIn.signingIn') : t('signIn.action')}
			</BusyButton>
		</form>
	);
}
