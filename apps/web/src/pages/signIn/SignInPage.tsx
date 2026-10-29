import { Archive, LogIn } from 'lucide-react';
import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { Navigate, useSearchParams } from 'react-router';

import { API_PATHS, SIGN_IN_ERROR_PARAM, signInErrorSchema } from '@archeion/shared';

import { ROUTES } from '@/app/routes';
import { useCurrentUser } from '@/hooks/useCurrentUser';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';

const HERO_ICON_SIZE = 24;
const ACTION_ICON_SIZE = 16;

export default function SignInPage(): ReactElement {
	const { t } = useTranslation();
	const [searchParams] = useSearchParams();
	const currentUser = useCurrentUser();
	const hasFailed = signInErrorSchema.safeParse(searchParams.get(SIGN_IN_ERROR_PARAM)).success;

	useDocumentTitle(t('signIn.title'));

	if (currentUser.status === 'signedIn') {
		return <Navigate to={ROUTES.home} replace />;
	}

	return (
		<div className="center-page">
			<div className="hero-card">
				<span className="hero-icon" aria-hidden="true">
					<Archive size={HERO_ICON_SIZE} />
				</span>
				<h1 tabIndex={-1}>{t('signIn.heading')}</h1>
				<p className="muted">{t('signIn.intro')}</p>
				{hasFailed && (
					<p role="alert" className="error-text">
						{t('signIn.failed')}
					</p>
				)}
				{/* A full navigation, not a router link: the API answers with a redirect to the provider. */}
				<a className="button button-large" href={API_PATHS.signIn}>
					<LogIn size={ACTION_ICON_SIZE} aria-hidden="true" />
					{t('signIn.action')}
				</a>
			</div>
		</div>
	);
}
