import { useQueryClient } from '@tanstack/react-query';
import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { Navigate, Outlet } from 'react-router';

import { QUERY_KEYS } from '@/api/queryKeys';
import { ROUTES } from '@/app/routes';
import UploadsProvider from '@/components/uploads/UploadsProvider';
import { useCurrentUser } from '@/hooks/useCurrentUser';
import { assertUnreachable } from '@/lib/assertUnreachable';

import { SignedInUserContext } from './signedInUser';

/**
 * Renders its child routes only for a signed-in person; anyone else goes to the sign-in page.
 */
export default function RequireSession(): ReactElement {
	const { t } = useTranslation();
	const queryClient = useQueryClient();
	const currentUser = useCurrentUser();

	function handleRetry(): void {
		void queryClient.invalidateQueries({ queryKey: QUERY_KEYS.me });
	}

	switch (currentUser.status) {
		case 'loading':
			return <p role="status">{t('session.checking')}</p>;
		case 'signedOut':
			return <Navigate to={ROUTES.signIn} replace />;
		case 'unavailable':
			return (
				<div role="alert">
					<p>{t('session.unavailable')}</p>
					<button type="button" className="button" onClick={handleRetry}>
						{t('session.retry')}
					</button>
				</div>
			);
		case 'signedIn':
			return (
				<SignedInUserContext value={currentUser.user}>
					<UploadsProvider>
						<Outlet />
					</UploadsProvider>
				</SignedInUserContext>
			);
		default:
			return assertUnreachable(currentUser);
	}
}
