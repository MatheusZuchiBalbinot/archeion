import { Menu } from 'lucide-react';
import type { ReactElement, RefObject } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';

import IconButton from '@/components/ui/IconButton/IconButton';
import { ROUTES } from '@/constants/routes';

import BrandMark from '../BrandMark/BrandMark';
import NotificationsMenu from '../NotificationsMenu/NotificationsMenu';

type MobileBarProps = {
	// The focus comes back here as the drawer closes.
	readonly toggleRef: RefObject<HTMLButtonElement | null>;
	readonly isOpen: boolean;
	readonly navId: string;
	// Only on a narrow screen, where the sidebar's own bell is not mounted.
	readonly hasNotifications: boolean;
	readonly onOpen: () => void;
};

/**
 * On a narrow screen, over the page: the button that opens the sidebar as a drawer, the brand and
 * the notifications.
 * A landmark of its own, the way to the navigation there. Hidden on a wide one, where the sidebar is
 * always there.
 */
export default function MobileBar({ toggleRef, isOpen, navId, hasNotifications, onOpen }: MobileBarProps): ReactElement {
	const { t } = useTranslation();

	return (
		<nav className="mobile-bar" aria-label={t('layout.menuBar')}>
			<IconButton
				ref={toggleRef}
				label={t('layout.openMenu')}
				icon={Menu}
				expandedControls={{ isExpanded: isOpen, controls: navId }}
				onClick={onOpen}
			/>
			<Link className="brand mobile-brand" to={ROUTES.home}>
				<BrandMark />
				<span className="brand-name">{t('app.name')}</span>
			</Link>
			{hasNotifications && (
				<span className="mobile-bar-end">
					<NotificationsMenu placement="below-end" />
				</span>
			)}
		</nav>
	);
}
