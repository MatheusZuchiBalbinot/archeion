import type { LucideIcon } from 'lucide-react';
import type { ReactElement, ReactNode } from 'react';

export type StatusTone = 'info' | 'danger';

type StatusIntroProps = {
	readonly tone: StatusTone;
	readonly icon: LucideIcon;
	readonly eyebrow: string;
	readonly title: string;
	readonly description: ReactNode;
	// Below a divider: the page's action and whatever goes with it.
	readonly footer?: ReactNode;
};

const ICON_SIZE = 24;

/**
 * The opening of a page without the drive around it (sign-in, a shared link, a missing page), as
 * the Centavo panel opens its pages: a signal in the tone's color, a line above the title, and the
 * page's one heading. The heading takes focus after a navigation, like every page's.
 */
export default function StatusIntro({ tone, icon: Icon, eyebrow, title, description, footer }: StatusIntroProps): ReactElement {
	return (
		<div className="status-intro" data-tone={tone}>
			<span className="status-intro-signal" aria-hidden="true">
				<Icon size={ICON_SIZE} />
			</span>
			<div className="status-intro-body">
				<p className="status-intro-eyebrow">{eyebrow}</p>
				<h1 tabIndex={-1} className="status-intro-title">
					{title}
				</h1>
				<div className="status-intro-description">{description}</div>
				{footer !== undefined && <div className="status-intro-footer">{footer}</div>}
			</div>
		</div>
	);
}
