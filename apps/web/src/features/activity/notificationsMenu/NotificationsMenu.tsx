import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { TFunction } from 'i18next';
import { Bell, CalendarClock, Images, Inbox, SquareArrowOutUpRight } from 'lucide-react';
import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';

import { NOTIFICATION_KIND, type LocatedNode, type NodeLocation, type Notification } from '@archeion/shared';

import { markNotificationsSeen, notificationsQuery } from '@/api/account/notificationsApi';
import { QUERY_KEYS } from '@/api/queryKeys';
import Menu, { type MenuItem } from '@/components/ui/overlays/menu/Menu';
import type { MenuPlacement } from '@/components/ui/overlays/menu/menuPlacement';
import { collectionRoute, folderRoute, ICON_SIZE, ROUTES } from '@/constants/archeion';
import { displayNameOf } from '@/features/items/folders';
import { useSpotlight } from '@/features/items/spotlight/spotlightContext';
import { useNow } from '@/hooks/useNow';
import { assertUnreachable } from '@/lib/assertUnreachable';
import { cx } from '@/lib/cx';
import { formatRelativeDate } from '@/lib/formatRelativeDate';
import { dateTimeFormat, localeOf } from '@/lib/locale';
import menuHeaderStyles from '@/styles/modules/menuHeader.module.css';

import styles from './NotificationsMenu.module.css';

type NotificationsMenuProps = {
	readonly placement: MenuPlacement;
};

// Often enough for "your link was just opened" to show up while the person works.
const POLL_MS = 60_000;

/**
 * Opening it marks them read.
 */
export default function NotificationsMenu({ placement }: NotificationsMenuProps): ReactElement {
	const { t, i18n } = useTranslation();
	const queryClient = useQueryClient();
	const navigate = useNavigate();
	const { markItems } = useSpotlight();
	const now = useNow();
	const locale = localeOf(i18n);
	const dateFormat = dateTimeFormat(locale, { dateStyle: 'short', timeStyle: 'short' });
	const query = useQuery({ ...notificationsQuery, refetchInterval: POLL_MS });
	const list = query.data?.ok === true ? query.data.data : null;
	const unreadCount = list?.unreadCount ?? 0;
	const label = unreadCount > 0 ? t('notifications.labelUnread', { count: unreadCount }) : t('notifications.label');
	const items = (list?.items ?? []).map(toMenuItem);

	async function markSeen(): Promise<void> {
		const marked = await markNotificationsSeen();

		// Left unsaid when it fails: the badge stays, and the next opening tries again.
		if (!marked.ok) {
			return;
		}

		await queryClient.invalidateQueries({ queryKey: QUERY_KEYS.notifications });
	}

	function showItem(item: LocatedNode): void {
		markItems([item.node.id]);
		void navigate(routeOf(item.location));
	}

	function toMenuItem(notice: Notification): MenuItem {
		const ago = formatRelativeDate(new Date(notice.at), now, locale);

		switch (notice.kind) {
			case NOTIFICATION_KIND.linkOpened:
				return {
					key: `${notice.kind}:${notice.item.node.id}`,
					label: `${t('notifications.linkOpened', { name: notice.item.node.name, count: notice.count })} · ${ago}`,
					icon: SquareArrowOutUpRight,
					onSelect: () => showItem(notice.item),
				};
			case NOTIFICATION_KIND.filesReceived:
				return {
					key: `${notice.kind}:${notice.folder.id}`,
					label: `${t('notifications.filesReceived', { folder: folderNameOf(notice.folder), count: notice.count })} · ${ago}`,
					icon: Inbox,
					onSelect: () => void navigate(routeOf(notice.folder)),
				};
			case NOTIFICATION_KIND.albumOpened:
				return {
					key: `${notice.kind}:${notice.collection.id}`,
					label: `${t('notifications.albumOpened', { name: notice.collection.name, count: notice.count })} · ${ago}`,
					icon: Images,
					onSelect: () => void navigate(collectionRoute(notice.collection.id)),
				};
			case NOTIFICATION_KIND.uploadLinkEnding:
				return {
					key: `${notice.kind}:${notice.folder.id}`,
					label: t('notifications.uploadLinkEnding', {
						folder: folderNameOf(notice.folder),
						when: dateFormat.format(new Date(notice.at)),
						count: notice.filesReceived,
					}),
					icon: CalendarClock,
					onSelect: () => void navigate(routeOf(notice.folder)),
				};
			case NOTIFICATION_KIND.linkExpiring:
				return {
					key: `${notice.kind}:${notice.item.node.id}`,
					label: t('notifications.linkExpiring', { name: notice.item.node.name, when: dateFormat.format(new Date(notice.at)) }),
					icon: CalendarClock,
					onSelect: () => showItem(notice.item),
				};
			default:
				return assertUnreachable(notice);
		}
	}

	function folderNameOf(folder: NodeLocation): string {
		return displayNameOf(folder, t);
	}

	return (
		<Menu
			label={label}
			tooltip={label}
			placement={placement}
			className="notifications"
			panelClassName={styles.notificationsPanel}
			triggerClassName={cx('button button-quiet button-icon', styles.notificationsTrigger)}
			trigger={
				<>
					<Bell size={ICON_SIZE.md} aria-hidden="true" />
					{unreadCount > 0 && (
						<span className={styles.notificationsBadge} aria-hidden="true">
							{unreadCount}
						</span>
					)}
				</>
			}
			header={<p className={menuHeaderStyles.menuHeader}>{headerOf(query.data?.ok, items.length, t)}</p>}
			items={items}
			onOpen={() => void markSeen()}
		/>
	);
}

function routeOf(folder: NodeLocation): string {
	return folder.isRoot ? ROUTES.home : folderRoute(folder.id);
}

function headerOf(isLoaded: boolean | undefined, count: number, t: TFunction): string {
	if (isLoaded === false) {
		return t('notifications.failed');
	}

	return count === 0 ? t('notifications.empty') : t('notifications.title');
}
