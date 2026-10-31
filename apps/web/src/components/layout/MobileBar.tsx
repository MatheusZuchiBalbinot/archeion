import { Menu } from 'lucide-react';
import type { ReactElement, RefObject } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';

import { ROUTES } from '@/app/routes';
import IconButton from '@/components/ui/IconButton';

import BrandMark from './BrandMark';

type MobileBarProps = {
	// The focus comes back here as the drawer closes.
	readonly toggleRef: RefObject<HTMLButtonElement | null>;
	readonly isOpen: boolean;
	readonly navId: string;
	readonly onOpen: () => void;
};

/**
 * On a narrow screen, over the page: the button that opens the sidebar as a drawer, and the brand.
 * A landmark of its own, the way to the navigation there. Hidden on a wide one, where the sidebar is
 * always there.
 */
export default function MobileBar({ toggleRef, isOpen, navId, onOpen }: MobileBarProps): ReactElement {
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
		</nav>
	);
}
