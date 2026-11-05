import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import InlineStatus from '@/components/ui/feedback/InlineStatus';
import LoadMoreFooter from '@/components/ui/feedback/loadMoreFooter/LoadMoreFooter';

import accountStyles from './account.module.css';
import { useSecurityEvents } from './useSecurityEvents';

/**
 * The person's own security trail: sign-ins, links made and revoked, what was deleted for good.
 */
export default function SecurityTrail(): ReactElement {
	const { t, i18n } = useTranslation();
	const trail = useSecurityEvents();
	const dateFormat = new Intl.DateTimeFormat(i18n.resolvedLanguage ?? i18n.language, { dateStyle: 'medium', timeStyle: 'short' });

	if (trail.status !== 'ready') {
		return <InlineStatus state={trail} />;
	}

	return (
		<>
			<ul className={accountStyles.accountList}>
				{trail.events.map((event) => (
					<li key={event.id}>
						<p className={accountStyles.accountItemTitle}>{t(`account.trail.actions.${event.action}`)}</p>
						<p className={accountStyles.accountItemMeta}>
							<time dateTime={event.occurredAt}>{dateFormat.format(new Date(event.occurredAt))}</time>
						</p>
					</li>
				))}
			</ul>
			{trail.hasMore && <LoadMoreFooter isLoading={trail.isLoadingMore} onLoadMore={trail.loadMore} />}
		</>
	);
}
