import { useId, useState, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import PageHeader from '@/components/ui/pageHeader/PageHeader';
import { useSignedInUser } from '@/features/session/signedInUser';
import { useSignOut } from '@/features/session/useSignOut';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import storageSectionStyles from '@/styles/modules/storageSection.module.css';

import accountStyles from '../account.module.css';
import ChangeEmailDialog from '../ChangeEmailDialog';
import ChangePasswordDialog from '../ChangePasswordDialog';
import DeleteAccountDialog from '../DeleteAccountDialog';
import SecurityTrail from '../SecurityTrail';
import SessionList from '../SessionList';

type ActiveDialog = (typeof ACCOUNT_DIALOG)[keyof typeof ACCOUNT_DIALOG];

const ACCOUNT_DIALOG = { email: 'email', password: 'password', delete: 'delete' } as const;

export default function AccountPage(): ReactElement {
	const { t } = useTranslation();
	const user = useSignedInUser();
	const { leave } = useSignOut();
	const emailTitleId = useId();
	const passwordTitleId = useId();
	const sessionsTitleId = useId();
	const trailTitleId = useId();
	const deleteTitleId = useId();
	const [activeDialog, setActiveDialog] = useState<ActiveDialog | null>(null);
	const { email } = user;

	useDocumentTitle(t('account.title'));

	function closeDialog(): void {
		setActiveDialog(null);
	}

	return (
		<div className="page-narrow">
			<PageHeader
				eyebrow={t('account.eyebrow')}
				title={t('account.title')}
				description={t('account.description', { email })}
			/>
			<div className={accountStyles.accountPage}>
				{/* The demonstration has no password: anyone may be in it, and nothing of it is theirs to keep. */}
				{!user.isDemo && (
					<>
						<section className={accountStyles.accountSection} aria-labelledby={emailTitleId}>
							<h2 id={emailTitleId} className={storageSectionStyles.storageSectionTitle}>
								{t('account.email.title')}
							</h2>
							<p className={storageSectionStyles.storageSectionDesc}>{t('account.email.description', { email })}</p>
							<div>
								<button
									type="button"
									className="button button-secondary"
									onClick={() => setActiveDialog(ACCOUNT_DIALOG.email)}
								>
									{t('account.email.action')}
								</button>
							</div>
						</section>
						<section className={accountStyles.accountSection} aria-labelledby={passwordTitleId}>
							<h2 id={passwordTitleId} className={storageSectionStyles.storageSectionTitle}>
								{t('account.password.title')}
							</h2>
							<p className={storageSectionStyles.storageSectionDesc}>{t('account.password.description')}</p>
							<div>
								<button
									type="button"
									className="button button-secondary"
									onClick={() => setActiveDialog(ACCOUNT_DIALOG.password)}
								>
									{t('account.password.action')}
								</button>
							</div>
						</section>
					</>
				)}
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
						<button
							type="button"
							className="button button-danger"
							onClick={() => setActiveDialog(ACCOUNT_DIALOG.delete)}
						>
							{t('session.deleteAccount.menu')}
						</button>
					</div>
				</section>
			</div>
			{activeDialog === ACCOUNT_DIALOG.email && <ChangeEmailDialog email={email} onClose={closeDialog} />}
			{activeDialog === ACCOUNT_DIALOG.password && <ChangePasswordDialog email={email} onClose={closeDialog} />}
			{activeDialog === ACCOUNT_DIALOG.delete && (
				<DeleteAccountDialog email={email} onDeleted={leave} onClose={closeDialog} />
			)}
		</div>
	);
}
