import { ChevronDown, type LucideIcon } from 'lucide-react';
import { useId, type ReactElement, type ReactNode } from 'react';
import { Link } from 'react-router';

import type { NavSectionFold } from '../useCollapsedNavSections/useCollapsedNavSections';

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

const ICON_SIZE = 16;
const CHEVRON_SIZE = 12;

// A group of links under a small label that names it, for screen readers too; a section that
// folds makes its label the disclosure button.
export function NavSection({ label, children, action, fold }: NavSectionProps): ReactElement {
	const labelId = useId();
	const listId = useId();
	const isExpanded = fold?.isCollapsed !== true;
	const heading =
		fold === undefined ? (
			<p id={labelId} className="nav-section-label">
				{label}
			</p>
		) : (
			<button
				id={labelId}
				type="button"
				className="nav-section-label nav-section-toggle"
				aria-expanded={isExpanded}
				aria-controls={listId}
				onClick={fold.onToggle}
			>
				{label}
				<ChevronDown size={CHEVRON_SIZE} aria-hidden="true" />
			</button>
		);

	return (
		<div className="nav-section" data-collapsed={isExpanded ? undefined : ''}>
			<div className="nav-section-head">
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
	return (
		<li>
			<Link to={entry.to} aria-current={isCurrent ? 'page' : undefined}>
				<entry.icon size={ICON_SIZE} aria-hidden="true" />
				{entry.label}
			</Link>
		</li>
	);
}
