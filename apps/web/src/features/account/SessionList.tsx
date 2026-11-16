import { useQuery } from '@tanstack/react-query';
import { useState, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import type { SessionList as SessionListDto } from '@archeion/shared';

import { endOtherSessions, endSession, sessionsQuery } from '@/api/account/sessionApi';
import { QUERY_KEYS } from '@/api/queryKeys';
import { queryStateOf } from '@/api/queryState';
import { useApiMutation } from '@/api/useApiMutation';
import { useToast } from '@/components/toast/toastContext';
import InlineStatus from '@/components/ui/feedback/InlineStatus';
import ConfirmDialog from '@/components/ui/overlays/confirmDialog/ConfirmDialog';
import { STATUS } from '@/constants/archeion';
import { dateTimeFormat, localeOf } from '@/lib/locale';

import accountStyles from './account.module.css';
import SessionLabelDialog from './SessionLabelDialog';

type Session = SessionListDto['items'][number];

/**
 * Where the person is signed in, by when each session began and was last used: no address nor
 * device is kept, only a name the person may give each. This one stays; "Sign out" in the menu ends it.
 */
export default function SessionList(): ReactElement {
	const { t, i18n } = useTranslation();
	const { showToast } = useToast();
	const query = useQuery(sessionsQuery);
	const sessions = queryStateOf(query);
	const ending = useApiMutation({
		call: endSession,
		invalidates: [],
		invalidatesEitherWay: [QUERY_KEYS.sessions, QUERY_KEYS.securityEvents],
		failureDisplay: 'toast',
	});
	const endingOthers = useApiMutation({
		call: endOtherSessions,
		invalidates: [],
		invalidatesEitherWay: [QUERY_KEYS.sessions, QUERY_KEYS.securityEvents],
		failureDisplay: 'toast',
	});
	const [isConfirmingOthers, setIsConfirmingOthers] = useState(false);
	const [labeling, setLabeling] = useState<Session | null>(null);
	const dateFormat = dateTimeFormat(localeOf(i18n), { dateStyle: 'medium', timeStyle: 'short' });

	async function endOthers(): Promise<void> {
		const result = await endingOthers.run(undefined);

		setIsConfirmingOthers(false);

		if (result.ok) {
			showToast({ tone: 'success', message: t('account.sessions.othersEnded', { count: result.data.ended }) });
		}
	}

	async function end(session: Session): Promise<void> {
		const result = await ending.run(session.id);

		if (result.ok) {
			showToast({ tone: 'success', message: t('account.sessions.ended') });
		}
	}

	if (sessions.status !== STATUS.ready) {
		return <InlineStatus state={sessions} />;
	}

	const otherCount = sessions.data.items.filter((session) => !session.isCurrent).length;

	return (
		<>
			{otherCount > 1 && (
				<button type="button" className="button button-secondary" onClick={() => setIsConfirmingOthers(true)}>
					{t('account.sessions.endOthers', { count: otherCount })}
				</button>
			)}
			{isConfirmingOthers && (
				<ConfirmDialog
					title={t('account.sessions.endOthersTitle', { count: otherCount })}
					confirmLabel={t('account.sessions.endOthers', { count: otherCount })}
					onConfirm={endOthers}
					onClose={() => setIsConfirmingOthers(false)}
				>
					<p>{t('account.sessions.endOthersText')}</p>
				</ConfirmDialog>
			)}
			{labeling !== null && <SessionLabelDialog session={labeling} onClose={() => setLabeling(null)} />}
			<ul className={accountStyles.accountList}>
				{sessions.data.items.map((session) => {
					const kind = session.isCurrent ? t('account.sessions.current') : t('account.sessions.other');
					const name = session.label ?? kind;

					return (
						<li key={session.id}>
							<div>
								<p className={accountStyles.accountItemTitle}>{name}</p>
								<p className={accountStyles.accountItemMeta}>
									{session.label !== null && `${kind} · `}
									{t('account.sessions.when', {
										started: dateFormat.format(new Date(session.createdAt)),
										lastSeen: dateFormat.format(new Date(session.lastSeenAt)),
									})}
								</p>
							</div>
							<span className={accountStyles.accountItemActions}>
								<button
									type="button"
									className="button button-quiet"
									aria-label={t('account.sessions.labelAction', { name })}
									onClick={() => setLabeling(session)}
								>
									{t('account.sessions.label')}
								</button>
								{!session.isCurrent && (
									<button type="button" className="button button-secondary" onClick={() => void end(session)}>
										{t('account.sessions.end')}
									</button>
								)}
							</span>
						</li>
					);
				})}
			</ul>
		</>
	);
}
