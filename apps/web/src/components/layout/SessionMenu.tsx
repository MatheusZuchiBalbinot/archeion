import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import { useCurrentUser } from '@/hooks/useCurrentUser';

import { useSignOut } from './useSignOut';

export default function SessionMenu(): ReactElement | null {
	const { t } = useTranslation();
	const currentUser = useCurrentUser();
	const { signOutFrom, isSigningOut } = useSignOut();

	if (currentUser.status !== 'signedIn') {
		return null;
	}

	return (
		<div className="session-menu">
			<span className="muted">{t('session.signedInAs', { email: currentUser.user.email })}</span>
			<button type="button" className="button button-secondary" disabled={isSigningOut} onClick={() => signOutFrom('thisDevice')}>
				{t('session.signOut')}
			</button>
			<button type="button" className="button button-quiet" disabled={isSigningOut} onClick={() => signOutFrom('everywhere')}>
				{t('session.signOutEverywhere')}
			</button>
		</div>
	);
}
