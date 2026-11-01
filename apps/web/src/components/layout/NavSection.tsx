import type { LucideIcon } from 'lucide-react';
import { useId, type ReactElement, type ReactNode } from 'react';
import { Link } from 'react-router';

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
};

type NavLinkItemProps = {
	readonly entry: NavEntry;
	readonly isCurrent: boolean;
};

const ICON_SIZE = 16;

// A group of links under a small label that names it, for screen readers too.
export function NavSection({ label, children, action }: NavSectionProps): ReactElement {
	const labelId = useId();

	return (
		<div className="nav-section">
			<div className="nav-section-head">
				<p id={labelId} className="nav-section-label">
					{label}
				</p>
				{action}
			</div>
			<ul aria-labelledby={labelId}>{children}</ul>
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
