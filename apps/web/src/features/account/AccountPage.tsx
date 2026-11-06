import { useId, useState, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import PageHeader from '@/components/ui/pageHeader/PageHeader';
import { STATUS } from '@/constants/archeion';
import { useCurrentUser } from '@/features/session/useCurrentUser';
import { useSignOut } from '@/features/session/useSignOut';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import storageSectionStyles from '@/styles/modules/storageSection.module.css';

import accountStyles from './account.module.css';
import DeleteAccountDialog from './DeleteAccountDialog';
import SecurityTrail from './SecurityTrail';
import SessionList from './SessionList';

export default function AccountPage(): ReactElement {
	const { t } = useTranslation();
	const currentUser = useCurrentUser();
	const { leave } = useSignOut();
	const sessionsTitleId = useId();
	const trailTitleId = useId();
	const deleteTitleId = useId();
	const [isDeleting, setIsDeleting] = useState(false);
	const email = currentUser.status === STATUS.signedIn ? currentUser.user.email : '';

	useDocumentTitle(t('account.title'));

	return (
		<div className="page-narrow">
			<PageHeader eyebrow={t('account.eyebrow')} title={t('account.title')} description={t('account.description', { email })} />
			<div className={accountStyles.accountPage}>
				<section className={accountStyles.accountSection} aria-labelledby={sessionsTitleId}>
					<h2 id={sessionsTitleId} className={storageSectionStyles.storageSectionTitle}>
						{t('account.sessions.title')}
					</h2>
					<p className={storageSectionStyles.storageSectionDesc}>{t('account.sessions.description')}</p>
					<SessionList />
				</section>
				<section className={accountStyles.accountSection} aria-labelledby={trailTitleId}>
					<h2 id={trailTitleId} className={storageSectionStyles.storageSectionTitle}>
						{t('account.trail.title')}
					</h2>
					<p className={storageSectionStyles.storageSectionDesc}>{t('account.trail.description')}</p>
					<SecurityTrail />
				</section>
				<section className={accountStyles.accountSection} aria-labelledby={deleteTitleId}>
					<h2 id={deleteTitleId} className={storageSectionStyles.storageSectionTitle}>
						{t('account.delete.title')}
					</h2>
					<p className={storageSectionStyles.storageSectionDesc}>{t('account.delete.description')}</p>
					<div>
						<button type="button" className="button button-danger" onClick={() => setIsDeleting(true)}>
							{t('session.deleteAccount.menu')}
						</button>
					</div>
				</section>
			</div>
			{isDeleting && <DeleteAccountDialog email={email} onDeleted={leave} onClose={() => setIsDeleting(false)} />}
		</div>
	);
}
