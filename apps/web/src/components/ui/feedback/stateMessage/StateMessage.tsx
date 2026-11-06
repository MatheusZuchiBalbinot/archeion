import { TriangleAlert, type LucideIcon } from 'lucide-react';
import type { ReactElement } from 'react';
import { Link } from 'react-router';

import { ICON_SIZE, TONE } from '@/constants/archeion';

import BusyButton from '../../BusyButton';

export type StateAction = {
	readonly label: string;
	readonly onClick: () => void;
	// While the request it started is on its way.
	readonly isBusy?: boolean;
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
	// Other first steps beside the action, quieter than it.
	readonly moreActions?: ReadonlyArray<StateAction>;
	readonly link?: StateLink;
};

// What a page says instead of its items: empty, or unable to load them.
export default function StateMessage({ title, text, icon, tone, action, moreActions = [], link }: StateMessageProps): ReactElement {
	const Icon = icon ?? TriangleAlert;

	return (
		<div className="state" role={tone === TONE.alert ? 'alert' : undefined}>
			<span className="state-icon">
				<Icon size={ICON_SIZE.xxl} aria-hidden="true" />
			</span>
			<p className="state-title">{title}</p>
			{text !== undefined && <p className="state-text">{text}</p>}
			{action !== undefined && moreActions.length === 0 && (
				<button type="button" className="button button-secondary" onClick={action.onClick}>
					{action.label}
				</button>
			)}
			{action !== undefined && moreActions.length > 0 && (
				<div className="state-actions">
					<button type="button" className="button" onClick={action.onClick}>
						{action.label}
					</button>
					{moreActions.map((more) => (
						<BusyButton key={more.label} className="button button-secondary" isBusy={more.isBusy === true} onClick={more.onClick}>
							{more.label}
						</BusyButton>
					))}
				</div>
			)}
			{link !== undefined && (
				<Link to={link.to} className="button button-secondary">
					{link.label}
				</Link>
			)}
		</div>
	);
}
