import { Compass, Link2, RotateCcw, Search, Upload, type LucideIcon } from 'lucide-react';
import { useId, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, Navigate, useLocation, useSearchParams } from 'react-router';

import { RETURN_TO_PARAM, safeReturnPath, TRASH_RETENTION_DAYS, type FileCategory } from '@archeion/shared';

import BrandMark from '@/components/ui/brandMark/BrandMark';
import BusyButton from '@/components/ui/BusyButton';
import { ICON_SIZE, ROUTES, STATUS } from '@/constants/archeion';
import { useCurrentUser } from '@/features/session/useCurrentUser';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';

import { signInArrivalOf } from '../domain/signInArrival';
import SignInForm from '../SignInForm';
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
 * What Archeion is, beside the form to sign in, the way to an account, and the demonstration where
 * the server offers one. A step that ends here (a confirmed address, a new password) says so and
 * fills in the email.
 */
export default function SignInPage(): ReactElement {
	const { t } = useTranslation();
	const [searchParams] = useSearchParams();
	const location = useLocation();
	const currentUser = useCurrentUser();
	const panelTitleId = useId();
	const demo = useDemoEntry();
	const arrival = signInArrivalOf(location.state);
	// The page that sent the person here, checked again: anything but a page of this app is dropped.
	const returnTo = safeReturnPath(searchParams.get(RETURN_TO_PARAM));

	useDocumentTitle(t('signIn.title'));

	if (currentUser.status === STATUS.signedIn) {
		return <Navigate to={returnTo ?? ROUTES.home} replace />;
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
				{arrival === null ? (
					<p className={styles.signInPanelText}>{t('signIn.panelText')}</p>
				) : (
					<p role="status" className={styles.signInNotice}>
						{t(`signIn.notices.${arrival.notice}`)}
					</p>
				)}
				<SignInForm initialEmail={arrival?.email ?? ''} />
				<div className={styles.signInInvite}>
					<h3>{t('signIn.noAccount.title')}</h3>
					<p>{t('signIn.noAccount.text')}</p>
					<Link className="button button-secondary" to={ROUTES.signUp}>
						{t('signIn.noAccount.action')}
					</Link>
				</div>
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
