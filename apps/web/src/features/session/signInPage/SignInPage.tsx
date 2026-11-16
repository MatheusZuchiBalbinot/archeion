import { Compass, Link2, LogIn, RotateCcw, Search, Upload, type LucideIcon } from 'lucide-react';
import { useId, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { Navigate, useSearchParams } from 'react-router';

import {
	API_PATHS,
	RETURN_TO_PARAM,
	safeReturnPath,
	SIGN_IN_ERROR_PARAM,
	signInErrorSchema,
	TRASH_RETENTION_DAYS,
	type FileCategory,
} from '@archeion/shared';

import BrandMark from '@/components/ui/brandMark/BrandMark';
import BusyButton from '@/components/ui/BusyButton';
import { ICON_SIZE, ROUTES, STATUS } from '@/constants/archeion';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { cx } from '@/lib/cx';

import { useCurrentUser } from '../useCurrentUser';
import styles from './SignInPage.module.css';
import { useDemoEntry } from './useDemoEntry';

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

/**
 * There is no sign-up form: accounts are made by invitation, so the panel says how to get one.
 */
export default function SignInPage(): ReactElement {
	const { t } = useTranslation();
	const [searchParams] = useSearchParams();
	const currentUser = useCurrentUser();
	const panelTitleId = useId();
	const demo = useDemoEntry();
	const hasFailed = signInErrorSchema.safeParse(searchParams.get(SIGN_IN_ERROR_PARAM)).success;
	// The page that sent the person here, which the API comes back to after the provider.
	const returnTo = safeReturnPath(searchParams.get(RETURN_TO_PARAM));
	const signInHref = returnTo === null ? API_PATHS.signIn : `${API_PATHS.signIn}?${new URLSearchParams({ [RETURN_TO_PARAM]: returnTo }).toString()}`;

	useDocumentTitle(t('signIn.title'));

	if (currentUser.status === STATUS.signedIn) {
		return <Navigate to={ROUTES.home} replace />;
	}

	return (
		<div className={styles.signIn}>
			<div className={styles.signInIntro}>
				<p className="page-eyebrow">{t('signIn.eyebrow')}</p>
				<h1 tabIndex={-1} className={styles.signInTitle}>
					{t('signIn.heading')}
				</h1>
				<p className={styles.signInLead}>{t('signIn.intro')}</p>
			</div>
			<section className={styles.signInPanel} aria-labelledby={panelTitleId}>
				<BrandMark className={styles.signInMark} />
				<h2 id={panelTitleId} className={styles.signInPanelTitle}>
					{t('signIn.panelTitle')}
				</h2>
				<p className={styles.signInPanelText}>{t('signIn.panelText')}</p>
				{hasFailed && (
					<p role="alert" className="error-text">
						{t('signIn.failed')}
					</p>
				)}
				{/* A full navigation, not a router link: the API answers with a redirect to the provider. */}
				<a className={cx('button button-large', styles.signInAction)} href={signInHref}>
					<LogIn size={ICON_SIZE.mdPlus} aria-hidden="true" />
					{t('signIn.action')}
				</a>
				<p className={styles.signInNote}>{t('signIn.hint')}</p>
				{demo.isAvailable && (
					<div className={styles.signInInvite}>
						<h3>{t('signIn.demo.title')}</h3>
						<p>{t('signIn.demo.text')}</p>
						<BusyButton className="button button-secondary" isBusy={demo.isStarting} onClick={demo.start}>
							<Compass size={ICON_SIZE.md} aria-hidden="true" />
							{demo.isStarting ? t('signIn.demo.starting') : t('signIn.demo.action')}
						</BusyButton>
					</div>
				)}
				<div className={styles.signInInvite}>
					<h3>{t('signIn.invite.title')}</h3>
					<p>{t('signIn.invite.text')}</p>
				</div>
			</section>
			<ul className={styles.signInFeatures} aria-label={t('signIn.features.title')}>
				{FEATURES.map((feature) => (
					<li key={feature.key}>
						<span className="node-icon" data-category={feature.category} aria-hidden="true">
							<feature.icon size={ICON_SIZE.xl} />
						</span>
						<span className={styles.signInFeatureText}>
							<strong>{t(`signIn.features.${feature.key}.title`)}</strong>
							{t(`signIn.features.${feature.key}.detail`, { days: TRASH_RETENTION_DAYS })}
						</span>
					</li>
				))}
			</ul>
		</div>
	);
}
