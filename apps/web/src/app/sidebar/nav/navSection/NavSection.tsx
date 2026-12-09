import { ChevronDown, type LucideIcon } from 'lucide-react';
import { useId, type ReactElement, type ReactNode } from 'react';
import { Link } from 'react-router';

import { ICON_SIZE } from '@/constants/archeion';
import { cx } from '@/lib/cx';

import { prefetchPage } from '../../../routes/pageLoaders/pageLoaders';
import type { NavSectionFold } from '../useCollapsedNavSections';
import styles from './NavSection.module.css';

export type NavEntry = {
	readonly to: string;
	readonly label: string;
	readonly icon: LucideIcon;
};

type NavSectionProps = {
	readonly label: string;
	readonly children: ReactNode;
	// Beside the label, such as the button that makes a new collection.
	readonly action?: ReactNode;
	// A section that folds: its label is the button. Folded, its list holds what the caller still
	// shows (the current page), or nothing.
	readonly fold?: NavSectionFold;
};

type NavLinkItemProps = {
	readonly entry: NavEntry;
	readonly isCurrent: boolean;
};

// Its label names the group for screen readers too; a section that folds makes its label the disclosure button.
export function NavSection({ label, children, action, fold }: NavSectionProps): ReactElement {
	const labelId = useId();
	const listId = useId();
	const isExpanded = fold?.isCollapsed !== true;
	const heading =
		fold === undefined ? (
			<p id={labelId} className={styles.navSectionLabel}>
				{label}
			</p>
		) : (
			<button
				id={labelId}
				type="button"
				className={cx(styles.navSectionLabel, styles.navSectionToggle)}
				aria-expanded={isExpanded}
				aria-controls={listId}
				onClick={fold.onToggle}
			>
				{label}
				<ChevronDown size={ICON_SIZE.xxs} aria-hidden="true" />
			</button>
		);

	return (
		<div className={styles.navSection} data-collapsed={isExpanded ? undefined : ''}>
			<div className={styles.navSectionHead}>
				{heading}
				{action}
			</div>
			<ul id={listId} aria-labelledby={labelId}>
				{children}
			</ul>
		</div>
	);
}

export function NavLinkItem({ entry, isCurrent }: NavLinkItemProps): ReactElement {
	function handleIntent(): void {
		prefetchPage(entry.to);
	}

	return (
		<li>
			<Link
				to={entry.to}
				aria-current={isCurrent ? 'page' : undefined}
				onPointerEnter={handleIntent}
				onFocus={handleIntent}
			>
				<entry.icon size={ICON_SIZE.lg} aria-hidden="true" />
				{entry.label}
			</Link>
		</li>
	);
}
