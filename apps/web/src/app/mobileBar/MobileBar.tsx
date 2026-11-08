import { Menu, Search } from 'lucide-react';
import type { ReactElement, RefObject } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';

import appStyles from '@/app/app.module.css';
import BrandMark from '@/components/ui/brandMark/BrandMark';
import IconButton from '@/components/ui/IconButton';
import { ROUTES } from '@/constants/archeion';
import { cx } from '@/lib/cx';

import NewMenu from '../sidebar/newMenu/NewMenu';
import styles from './MobileBar.module.css';

type MobileBarProps = {
	// The focus comes back here as the drawer closes.
	readonly toggleRef: RefObject<HTMLButtonElement | null>;
	readonly isOpen: boolean;
	readonly navId: string;
	// Only on a narrow screen, where the sidebar's own bell and "New" are not mounted.
	readonly isNarrow: boolean;
	readonly onOpen: () => void;
	readonly onSearch: () => void;
};

/**
 * A landmark of its own: the way to the navigation on a narrow screen, with what is done there most
 * a tap away: searching, and "New" (sending a photo).
 */
export default function MobileBar({ toggleRef, isOpen, navId, isNarrow, onOpen, onSearch }: MobileBarProps): ReactElement {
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
			<span className={styles.mobileBarEnd}>
				<IconButton label={t('search.label')} icon={Search} onClick={onSearch} />
				{isNarrow && <NewMenu />}
			</span>
		</nav>
	);
}
