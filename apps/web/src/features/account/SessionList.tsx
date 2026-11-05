import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import type { SessionList as SessionListDto } from '@archeion/shared';

import { describeApiError } from '@/api/describeApiError';
import { QUERY_KEYS } from '@/api/queryKeys';
import { queryStateOf } from '@/api/queryState';
import { endSession, listSessions } from '@/api/sessionApi';
import { useToast } from '@/components/toast/toastContext';
import InlineStatus from '@/components/ui/feedback/InlineStatus';

import accountStyles from './account.module.css';

type Session = SessionListDto['items'][number];

/**
 * Where the person is signed in, by when each session began and was last used: no address nor
 * device is kept. This one stays; "Sign out" in the menu ends it.
 */
export default function SessionList(): ReactElement {
	const { t, i18n } = useTranslation();
	const { showToast } = useToast();
	const queryClient = useQueryClient();
	const query = useQuery({ queryKey: QUERY_KEYS.sessions, queryFn: listSessions });
	const sessions = queryStateOf(query);
	const dateFormat = new Intl.DateTimeFormat(i18n.resolvedLanguage ?? i18n.language, { dateStyle: 'medium', timeStyle: 'short' });

	async function end(session: Session): Promise<void> {
		const result = await endSession(session.id);

		showToast(result.ok ? { tone: 'success', message: t('account.sessions.ended') } : { tone: 'error', message: describeApiError(result.error, t) });
		await queryClient.invalidateQueries({ queryKey: QUERY_KEYS.sessions });
		await queryClient.invalidateQueries({ queryKey: QUERY_KEYS.securityEvents });
	}

	if (sessions.status !== 'ready') {
		return <InlineStatus state={sessions} />;
	}

	return (
		<ul className={accountStyles.accountList}>
			{sessions.data.items.map((session) => (
				<li key={session.id}>
					<div>
						<p className={accountStyles.accountItemTitle}>{session.isCurrent ? t('account.sessions.current') : t('account.sessions.other')}</p>
						<p className={accountStyles.accountItemMeta}>
							{t('account.sessions.when', {
								started: dateFormat.format(new Date(session.createdAt)),
								lastSeen: dateFormat.format(new Date(session.lastSeenAt)),
							})}
						</p>
					</div>
					{!session.isCurrent && (
						<button type="button" className="button button-secondary" onClick={() => void end(session)}>
							{t('account.sessions.end')}
						</button>
					)}
				</li>
			))}
		</ul>
	);
}
