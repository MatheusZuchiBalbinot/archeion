import { useQueryClient } from '@tanstack/react-query';
import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { Navigate, Outlet } from 'react-router';

import { QUERY_KEYS } from '@/api/queryKeys';
import LoadingRows from '@/components/ui/feedback/loadingRows/LoadingRows';
import StateMessage from '@/components/ui/feedback/stateMessage/StateMessage';
import { ROUTES, STATUS } from '@/constants/archeion';
import { assertUnreachable } from '@/lib/assertUnreachable';

import { SignedInUserContext } from './signedInUser';
import { useCurrentUser } from './useCurrentUser';
import { useSessionEnd } from './useSessionEnd';

export default function RequireSession(): ReactElement {
	const { t } = useTranslation();
	const queryClient = useQueryClient();
	const currentUser = useCurrentUser();

	useSessionEnd();

	function handleRetry(): void {
		void queryClient.invalidateQueries({ queryKey: QUERY_KEYS.me });
	}

	switch (currentUser.status) {
		case STATUS.loading:
			return <LoadingRows />;
		case STATUS.signedOut:
			return <Navigate to={ROUTES.signIn} replace />;
		case STATUS.unavailable:
			return <StateMessage tone="alert" title={t('session.unavailable')} action={{ label: t('session.retry'), onClick: handleRetry }} />;
		case STATUS.signedIn:
			return (
				<SignedInUserContext value={currentUser.user}>
					<Outlet />
				</SignedInUserContext>
			);
		default:
			return assertUnreachable(currentUser);
	}
}
