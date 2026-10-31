import { TriangleAlert, type LucideIcon } from 'lucide-react';
import type { ReactElement } from 'react';
import { Link } from 'react-router';

export type StateAction = {
	readonly label: string;
	readonly onClick: () => void;
};

// A way out, for a page with nothing to show (a folder that does not exist).
type StateLink = {
	readonly label: string;
	readonly to: string;
};

type StateMessageProps = {
	readonly title: string;
	readonly text?: string;
	readonly icon?: LucideIcon;
	// An alert is announced as it appears, for a failure; the rest is read in its turn.
	readonly tone?: 'alert';
	readonly action?: StateAction;
	readonly link?: StateLink;
};

const ICON_SIZE = 22;

// What a page says instead of its items: empty, or unable to load them.
export default function StateMessage({ title, text, icon, tone, action, link }: StateMessageProps): ReactElement {
	const Icon = icon ?? TriangleAlert;

	return (
		<div className="state" role={tone === 'alert' ? 'alert' : undefined}>
			<span className="state-icon">
				<Icon size={ICON_SIZE} aria-hidden="true" />
			</span>
			<p className="state-title">{title}</p>
			{text !== undefined && <p className="state-text">{text}</p>}
			{action !== undefined && (
				<button type="button" className="button button-secondary" onClick={action.onClick}>
					{action.label}
				</button>
			)}
			{link !== undefined && (
				<Link to={link.to} className="button button-secondary">
					{link.label}
				</Link>
			)}
		</div>
	);
}
