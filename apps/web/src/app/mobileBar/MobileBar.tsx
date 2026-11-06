import { Menu } from 'lucide-react';
import type { ReactElement, RefObject } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';

import appStyles from '@/app/app.module.css';
import BrandMark from '@/components/ui/brandMark/BrandMark';
import IconButton from '@/components/ui/IconButton';
import { ROUTES } from '@/constants/archeion';
import NotificationsMenu from '@/features/activity/notificationsMenu/NotificationsMenu';
import { cx } from '@/lib/cx';

import styles from './MobileBar.module.css';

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
 * A landmark of its own: the way to the navigation on a narrow screen.
 */
export default function MobileBar({ toggleRef, isOpen, navId, hasNotifications, onOpen }: MobileBarProps): ReactElement {
	const { t } = useTranslation();

	return (
		<nav className={styles.mobileBar} aria-label={t('layout.menuBar')}>
			<IconButton
				ref={toggleRef}
				label={t('layout.openMenu')}
				icon={Menu}
				expandedControls={{ isExpanded: isOpen, controls: navId }}
				onClick={onOpen}
			/>
			<Link className={cx(appStyles.brand, styles.mobileBrand)} to={ROUTES.home}>
				<BrandMark />
				<span className={appStyles.brandName}>{t('app.name')}</span>
			</Link>
			{hasNotifications && (
				<span className={styles.mobileBarEnd}>
					<NotificationsMenu placement="below-end" />
				</span>
			)}
		</nav>
	);
}
