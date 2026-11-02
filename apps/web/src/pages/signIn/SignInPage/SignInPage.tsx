import { Link2, LogIn, RotateCcw, Search, Upload, type LucideIcon } from 'lucide-react';
import { useId, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { Navigate, useSearchParams } from 'react-router';

import { API_PATHS, SIGN_IN_ERROR_PARAM, signInErrorSchema, TRASH_RETENTION_DAYS, type FileCategory } from '@archeion/shared';

import BrandMark from '@/components/layout/BrandMark/BrandMark';
import { useCurrentUser } from '@/components/session/useCurrentUser/useCurrentUser';
import { ROUTES } from '@/constants/routes';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';

type Feature = {
	readonly key: 'upload' | 'share' | 'trash' | 'find';
	readonly icon: LucideIcon;
	// Borrowed from the file icons, so each line has its own color, as the cards of the drive do.
	readonly category: FileCategory | 'folder';
};

const FEATURES: ReadonlyArray<Feature> = [
	{ key: 'upload', icon: Upload, category: 'document' },
	{ key: 'share', icon: Link2, category: 'folder' },
	{ key: 'trash', icon: RotateCcw, category: 'presentation' },
	{ key: 'find', icon: Search, category: 'spreadsheet' },
];
const FEATURE_ICON_SIZE = 20;
const ACTION_ICON_SIZE = 17;

/**
 * Where a signed-out person lands: what Archeion is, beside a panel that sends them to the provider's
 * sign-in page. There is no sign-up form: accounts are made by invitation, so the
 * panel says how to get one.
 */
export default function SignInPage(): ReactElement {
	const { t } = useTranslation();
	const [searchParams] = useSearchParams();
	const currentUser = useCurrentUser();
	const panelTitleId = useId();
	const hasFailed = signInErrorSchema.safeParse(searchParams.get(SIGN_IN_ERROR_PARAM)).success;

	useDocumentTitle(t('signIn.title'));

	if (currentUser.status === 'signedIn') {
		return <Navigate to={ROUTES.home} replace />;
	}

	return (
		<div className="sign-in">
			<div className="sign-in-intro">
				<p className="page-eyebrow">{t('signIn.eyebrow')}</p>
				<h1 tabIndex={-1} className="sign-in-title">
					{t('signIn.heading')}
				</h1>
				<p className="sign-in-lead">{t('signIn.intro')}</p>
			</div>
			<section className="sign-in-panel" aria-labelledby={panelTitleId}>
				<BrandMark className="sign-in-mark" />
				<h2 id={panelTitleId} className="sign-in-panel-title">
					{t('signIn.panelTitle')}
				</h2>
				<p className="sign-in-panel-text">{t('signIn.panelText')}</p>
				{hasFailed && (
					<p role="alert" className="error-text">
						{t('signIn.failed')}
					</p>
				)}
				{/* A full navigation, not a router link: the API answers with a redirect to the provider. */}
				<a className="button button-large sign-in-action" href={API_PATHS.signIn}>
					<LogIn size={ACTION_ICON_SIZE} aria-hidden="true" />
					{t('signIn.action')}
				</a>
				<p className="sign-in-note">{t('signIn.hint')}</p>
				<div className="sign-in-invite">
					<h3>{t('signIn.invite.title')}</h3>
					<p>{t('signIn.invite.text')}</p>
				</div>
			</section>
			<ul className="sign-in-features" aria-label={t('signIn.features.title')}>
				{FEATURES.map((feature) => (
					<li key={feature.key}>
						<span className="node-icon" data-category={feature.category} aria-hidden="true">
							<feature.icon size={FEATURE_ICON_SIZE} />
						</span>
						<span className="sign-in-feature-text">
							<strong>{t(`signIn.features.${feature.key}.title`)}</strong>
							{t(`signIn.features.${feature.key}.detail`, { days: TRASH_RETENTION_DAYS })}
						</span>
					</li>
				))}
			</ul>
		</div>
	);
}
