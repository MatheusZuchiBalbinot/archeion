import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import ToastProvider from '@/components/toast/ToastProvider';
import { useCurrentUser } from '@/hooks/useCurrentUser';

import AppProviders from './AppProviders';
import AppShell from './AppShell';

const MAIN_CONTENT_ID = 'main-content';

/**
 * Every page inside the app's frame: the skip link, what all pages can reach, and the shell, drawn
 * once the API says who is there.
 */
export default function AppLayout(): ReactElement {
	const { t } = useTranslation();
	const currentUser = useCurrentUser();
	const user = currentUser.status === 'signedIn' ? currentUser.user : null;

	return (
		<ToastProvider>
			<a className="skip-link" href={`#${MAIN_CONTENT_ID}`}>
				{t('layout.skipToContent')}
			</a>
			<AppProviders sessionKey={user?.id ?? null}>
				{/* Until the API answers, neither layout is drawn: the signed-out one would show its bar for a
				    moment and then jump to the sidebar (the page's largest layout shift on every load). */}
				{currentUser.status === 'loading' ? (
					<div className="shell" data-layout="pending" aria-busy="true" />
				) : (
					<AppShell user={user} mainContentId={MAIN_CONTENT_ID} />
				)}
			</AppProviders>
		</ToastProvider>
	);
}
