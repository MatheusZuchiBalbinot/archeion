import { Archive, LogIn } from 'lucide-react';
import { useId, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { Navigate, useSearchParams } from 'react-router';

import { API_PATHS, SIGN_IN_ERROR_PARAM, signInErrorSchema, TRASH_RETENTION_DAYS } from '@archeion/shared';

import { ROUTES } from '@/app/routes';
import StatusIntro from '@/components/ui/StatusIntro';
import { useCurrentUser } from '@/hooks/useCurrentUser';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';

const ACTION_ICON_SIZE = 16;
const FEATURES = ['upload', 'share', 'trash', 'find'] as const;

export default function SignInPage(): ReactElement {
	const { t } = useTranslation();
	const [searchParams] = useSearchParams();
	const currentUser = useCurrentUser();
	const featuresTitleId = useId();
	const hasFailed = signInErrorSchema.safeParse(searchParams.get(SIGN_IN_ERROR_PARAM)).success;

	useDocumentTitle(t('signIn.title'));

	if (currentUser.status === 'signedIn') {
		return <Navigate to={ROUTES.home} replace />;
	}

	const footer = (
		<>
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
			<p className="status-intro-note">{t('signIn.hint')}</p>
		</>
	);

	return (
		<div className="welcome">
			<StatusIntro
				tone="info"
				icon={Archive}
				eyebrow={t('signIn.eyebrow')}
				title={t('signIn.heading')}
				description={t('signIn.intro')}
				footer={footer}
			/>
			<section className="card welcome-features" aria-labelledby={featuresTitleId}>
				<div className="card-header">
					<h2 id={featuresTitleId} className="card-title">
						{t('signIn.features.title')}
					</h2>
				</div>
				<ol className="step-list">
					{FEATURES.map((feature) => (
						<li key={feature}>
							<span>
								<strong>{t(`signIn.features.${feature}.title`)}</strong> {t(`signIn.features.${feature}.detail`, { days: TRASH_RETENTION_DAYS })}
							</span>
						</li>
					))}
				</ol>
			</section>
		</div>
	);
}
