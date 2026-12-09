import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import appStyles from '@/app/app.module.css';
import ToastProvider from '@/components/toast/toastProvider/ToastProvider';
import TooltipLayer from '@/components/ui/tooltipLayer/TooltipLayer';
import { STATUS } from '@/constants/archeion';
import { useCurrentUser } from '@/features/session/useCurrentUser/useCurrentUser';

import AppProviders from '../AppProviders';
import AppShell from '../appShell/AppShell';

const MAIN_CONTENT_ID = 'main-content';

/**
 * Nothing is drawn until the API says who is there, so the frame of whoever left never shows.
 */
export default function AppLayout(): ReactElement {
	const { t } = useTranslation();
	const currentUser = useCurrentUser();
	const user = currentUser.status === STATUS.signedIn ? currentUser.user : null;

	return (
		<ToastProvider>
			<a className="skip-link" href={`#${MAIN_CONTENT_ID}`}>
				{t('layout.skipToContent')}
			</a>
			<AppProviders sessionKey={user?.id ?? null}>
				{/* Until the API answers, neither layout is drawn: the signed-out one would show its bar for a
				    moment and then jump to the sidebar (the page's largest layout shift on every load). */}
				{currentUser.status === STATUS.loading ? (
					<div className={appStyles.shell} data-layout="pending" aria-busy="true" />
				) : (
					<AppShell user={user} mainContentId={MAIN_CONTENT_ID} />
				)}
			</AppProviders>
			<TooltipLayer />
		</ToastProvider>
	);
}
