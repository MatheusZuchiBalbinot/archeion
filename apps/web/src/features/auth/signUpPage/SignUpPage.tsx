import { useRef, useState, type FormEvent, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, Navigate } from 'react-router';

import type { SignUpRequest } from '@archeion/shared';

import { signUp } from '@/api/account/authApi';
import { describeApiError } from '@/api/describeApiError';
import { useApiMutation } from '@/api/useApiMutation';
import { useToast } from '@/components/toast/toastContext';
import BusyButton from '@/components/ui/BusyButton';
import { API_ERROR_CODE, FAILURE_DISPLAY, ROUTES, STATUS, TONE } from '@/constants/archeion';
import { useCurrentUser } from '@/features/session/useCurrentUser/useCurrentUser';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { toLanguage } from '@/i18n/i18n';
import { cx } from '@/lib/cx';

import authStyles from '../auth.module.css';
import AuthCard from '../authCard/AuthCard';
import { emailProblemOf, newPasswordProblemOf } from '../domain/credentialChecks/credentialChecks';
import { emailErrorText, newPasswordErrorText, newPasswordHint } from '../fields/credentialErrors';
import EmailField from '../fields/EmailField';
import PasswordField from '../fields/PasswordField';

type FieldErrors = { readonly email: string | null; readonly password: string | null };

// The request stays while the page is open, so "Send it again" needs nothing typed twice.
type PageState =
	| { readonly status: 'editing'; readonly errors: FieldErrors }
	| { readonly status: 'sent'; readonly request: SignUpRequest };

const NO_ERRORS: FieldErrors = { email: null, password: null };

/**
 * The account opens only from the link sent to the address. The answer is the same for an address that already has an
 * account (its owner gets an email saying so), so the page never tells who signed up.
 */
export default function SignUpPage(): ReactElement {
	const { t, i18n } = useTranslation();
	const { showToast } = useToast();
	const currentUser = useCurrentUser();
	const emailRef = useRef<HTMLInputElement>(null);
	const passwordRef = useRef<HTMLInputElement>(null);
	const [email, setEmail] = useState('');
	const [password, setPassword] = useState('');
	const [pageState, setPageState] = useState<PageState>({ status: 'editing', errors: NO_ERRORS });
	const sending = useApiMutation({ call: signUp, invalidates: [], failureDisplay: FAILURE_DISPLAY.custom });

	useDocumentTitle(t('auth.signUp.title'));

	if (currentUser.status === STATUS.signedIn) {
		return <Navigate to={ROUTES.home} replace />;
	}

	function showErrors(errors: FieldErrors): void {
		setPageState({ status: 'editing', errors });
		(errors.email === null ? passwordRef : emailRef).current?.focus();
	}

	async function handleSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
		event.preventDefault();

		const errors: FieldErrors = {
			email: emailErrorText(emailProblemOf(email), t),
			password: newPasswordErrorText(newPasswordProblemOf(password), t),
		};
		const hasErrors = errors.email !== null || errors.password !== null;

		if (hasErrors) {
			showErrors(errors);

			return;
		}

		const request: SignUpRequest = { email: email.trim(), password, language: toLanguage(i18n.resolvedLanguage) };
		const result = await sending.run(request);

		if (result.ok) {
			setPageState({ status: 'sent', request });

			return;
		}

		if (result.error === API_ERROR_CODE.password_too_weak) {
			showErrors({ email: null, password: describeApiError(result.error, t) });

			return;
		}

		setPageState({ status: 'editing', errors: NO_ERRORS });
		showToast({ tone: TONE.error, message: describeApiError(result.error, t) });
	}

	async function handleResend(request: SignUpRequest): Promise<void> {
		const result = await sending.run(request);
		const message = result.ok ? t('auth.signUp.sent.resent') : describeApiError(result.error, t);

		showToast({ tone: result.ok ? TONE.success : TONE.error, message });
	}

	function handleOtherAddress(): void {
		setPassword('');
		setPageState({ status: 'editing', errors: NO_ERRORS });
	}

	if (pageState.status === STATUS.sent) {
		const { request } = pageState;

		return (
			<AuthCard title={t('auth.signUp.sent.title')} lead={t('auth.signUp.sent.text', { email: request.email })}>
				<p className={authStyles.authAside}>{t('auth.checkInbox')}</p>
				<div className={authStyles.authActions}>
					<BusyButton className="button" isBusy={sending.isRunning} onClick={() => void handleResend(request)}>
						{t('auth.signUp.sent.resend')}
					</BusyButton>
					<button type="button" className="button button-secondary" onClick={handleOtherAddress}>
						{t('auth.signUp.sent.otherAddress')}
					</button>
				</div>
				<Link className={authStyles.authAside} to={ROUTES.signIn}>
					{t('auth.backToSignIn')}
				</Link>
			</AuthCard>
		);
	}

	return (
		<AuthCard title={t('auth.signUp.title')} lead={t('auth.signUp.lead')}>
			<form className={authStyles.authForm} onSubmit={(event) => void handleSubmit(event)} noValidate>
				<EmailField
					ref={emailRef}
					label={t('auth.email')}
					value={email}
					error={pageState.errors.email}
					autoComplete="username"
					onChange={setEmail}
				/>
				<PasswordField
					ref={passwordRef}
					label={t('auth.password')}
					value={password}
					error={pageState.errors.password}
					hint={newPasswordHint(t)}
					autoComplete="new-password"
					onChange={setPassword}
				/>
				<BusyButton
					type="submit"
					className={cx('button', 'button-large', authStyles.authSubmit)}
					isBusy={sending.isRunning}
				>
					{sending.isRunning ? t('auth.signUp.creating') : t('auth.signUp.action')}
				</BusyButton>
			</form>
			<p className={authStyles.authAside}>
				{t('auth.signUp.haveAccount')} <Link to={ROUTES.signIn}>{t('signIn.action')}</Link>
			</p>
		</AuthCard>
	);
}
