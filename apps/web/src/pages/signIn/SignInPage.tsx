import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { Navigate, useSearchParams } from 'react-router';

import { API_PATHS, SIGN_IN_ERROR_PARAM, signInErrorSchema } from '@archeion/shared';

import { ROUTES } from '@/app/routes';
import { useCurrentUser } from '@/hooks/useCurrentUser';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';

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
		<>
			<h1 tabIndex={-1}>{t('signIn.heading')}</h1>
			{hasFailed && (
				<p role="alert" className="error-text">
					{t('signIn.failed')}
				</p>
			)}
			<p>{t('signIn.intro')}</p>
			{/* A full navigation, not a router link: the API answers with a redirect to the provider. */}
			<a className="button" href={API_PATHS.signIn}>
				{t('signIn.action')}
			</a>
		</>
	);
}
