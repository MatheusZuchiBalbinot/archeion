import { useRef, useState, type FormEvent, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, Navigate } from 'react-router';

import type { AccountEmailRequest } from '@archeion/shared';

import { requestPasswordReset } from '@/api/account/authApi';
import { useApiMutation } from '@/api/useApiMutation';
import BusyButton from '@/components/ui/BusyButton';
import { FAILURE_DISPLAY, ROUTES, STATUS } from '@/constants/archeion';
import { useCurrentUser } from '@/features/session/useCurrentUser/useCurrentUser';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { toLanguage } from '@/i18n/i18n';
import { cx } from '@/lib/cx';

import authStyles from '../auth.module.css';
import AuthCard from '../authCard/AuthCard';
import { emailProblemOf } from '../domain/credentialChecks/credentialChecks';
import { emailErrorText } from '../fields/credentialErrors';
import EmailField from '../fields/EmailField';

type PageState =
	| { readonly status: 'editing'; readonly emailError: string | null }
	| { readonly status: 'sent'; readonly email: string };

/** The answer is the same whether the address has an account, so the page says "if", and never tells who has one. */
export default function ForgotPasswordPage(): ReactElement {
	const { t, i18n } = useTranslation();
	const currentUser = useCurrentUser();
	const emailRef = useRef<HTMLInputElement>(null);
	const [email, setEmail] = useState('');
	const [pageState, setPageState] = useState<PageState>({ status: 'editing', emailError: null });
	const sending = useApiMutation({
		call: requestPasswordReset,
		invalidates: [],
		failureDisplay: FAILURE_DISPLAY.toast,
	});

	useDocumentTitle(t('auth.forgotPassword.title'));

	if (currentUser.status === STATUS.signedIn) {
		return <Navigate to={ROUTES.home} replace />;
	}

	async function handleSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
		event.preventDefault();

		const emailError = emailErrorText(emailProblemOf(email), t);

		if (emailError !== null) {
			setPageState({ status: 'editing', emailError });
			emailRef.current?.focus();

			return;
		}

		const request: AccountEmailRequest = { email: email.trim(), language: toLanguage(i18n.resolvedLanguage) };
		const result = await sending.run(request);

		if (result.ok) {
			setPageState({ status: 'sent', email: request.email });

			return;
		}

		setPageState({ status: 'editing', emailError: null });
	}

	if (pageState.status === STATUS.sent) {
		return (
			<AuthCard
				title={t('auth.forgotPassword.sent.title')}
				lead={t('auth.forgotPassword.sent.text', { email: pageState.email })}
			>
				<p className={authStyles.authAside}>{t('auth.checkInbox')}</p>
				<div className={authStyles.authActions}>
					<button
						type="button"
						className="button button-secondary"
						onClick={() => setPageState({ status: 'editing', emailError: null })}
					>
						{t('auth.forgotPassword.sent.otherAddress')}
					</button>
				</div>
				<Link className={authStyles.authAside} to={ROUTES.signIn}>
					{t('auth.backToSignIn')}
				</Link>
			</AuthCard>
		);
	}

	return (
		<AuthCard title={t('auth.forgotPassword.title')} lead={t('auth.forgotPassword.lead')}>
			<form className={authStyles.authForm} onSubmit={(event) => void handleSubmit(event)} noValidate>
				<EmailField
					ref={emailRef}
					label={t('auth.email')}
					value={email}
					error={pageState.emailError}
					autoComplete="email"
					onChange={setEmail}
				/>
				<BusyButton
					type="submit"
					className={cx('button', 'button-large', authStyles.authSubmit)}
					isBusy={sending.isRunning}
				>
					{sending.isRunning ? t('auth.forgotPassword.sending') : t('auth.forgotPassword.action')}
				</BusyButton>
			</form>
			<Link className={authStyles.authAside} to={ROUTES.signIn}>
				{t('auth.backToSignIn')}
			</Link>
		</AuthCard>
	);
}
