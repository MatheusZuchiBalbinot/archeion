import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { TFunction } from 'i18next';
import { Bell, CalendarClock, Images, Inbox, SquareArrowOutUpRight } from 'lucide-react';
import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';

import type { LocatedNode, NodeLocation, Notification } from '@archeion/shared';

import { listNotifications, markNotificationsSeen } from '@/api/notificationsApi';
import { QUERY_KEYS } from '@/api/queryKeys';
import Menu, { type MenuItem, type MenuPlacement } from '@/components/ui/overlays/menu/Menu';
import { collectionRoute, folderRoute, ROUTES } from '@/constants/routes';
import { useSpotlight } from '@/features/items/spotlight/spotlightContext';
import { useNow } from '@/hooks/useNow';
import { assertUnreachable } from '@/lib/assertUnreachable';
import { cx } from '@/lib/cx';
import { formatRelativeDate } from '@/lib/formatRelativeDate';
import menuHeaderStyles from '@/styles/menuHeader.module.css';

import styles from './NotificationsMenu.module.css';

type NotificationsMenuProps = {
	readonly placement: MenuPlacement;
};

// Often enough for "your link was just opened" to show up while the person works.
const POLL_MS = 60_000;
const ICON_SIZE = 16;

/**
 * Opening it marks them read.
 */
export default function NotificationsMenu({ placement }: NotificationsMenuProps): ReactElement {
	const { t, i18n } = useTranslation();
	const queryClient = useQueryClient();
	const navigate = useNavigate();
	const { markItems } = useSpotlight();
	const now = useNow();
	const locale = i18n.resolvedLanguage ?? i18n.language;
	const dateFormat = new Intl.DateTimeFormat(locale, { dateStyle: 'short', timeStyle: 'short' });
	const query = useQuery({ queryKey: QUERY_KEYS.notifications, queryFn: listNotifications, refetchInterval: POLL_MS });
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
			case 'linkOpened':
				return {
					key: `${notice.kind}:${notice.item.node.id}`,
					label: `${t('notifications.linkOpened', { name: notice.item.node.name, count: notice.count })} · ${ago}`,
					icon: SquareArrowOutUpRight,
					onSelect: () => showItem(notice.item),
				};
			case 'filesReceived':
				return {
					key: `${notice.kind}:${notice.folder.id}`,
					label: `${t('notifications.filesReceived', { folder: folderNameOf(notice.folder), count: notice.count })} · ${ago}`,
					icon: Inbox,
					onSelect: () => void navigate(routeOf(notice.folder)),
				};
			case 'albumOpened':
				return {
					key: `${notice.kind}:${notice.collection.id}`,
					label: `${t('notifications.albumOpened', { name: notice.collection.name, count: notice.count })} · ${ago}`,
					icon: Images,
					onSelect: () => void navigate(collectionRoute(notice.collection.id)),
				};
			case 'uploadLinkEnding':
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
			case 'linkExpiring':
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
		return folder.isRoot ? t('folders.rootName') : folder.name;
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
					<Bell size={ICON_SIZE} aria-hidden="true" />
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
