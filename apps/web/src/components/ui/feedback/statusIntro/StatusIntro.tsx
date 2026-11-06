import type { LucideIcon } from 'lucide-react';
import type { ReactElement, ReactNode } from 'react';

import { ICON_SIZE } from '@/constants/archeion';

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

/**
 * The heading takes focus after a navigation, like every page's.
 */
export default function StatusIntro({ tone, icon: Icon, eyebrow, title, description, footer }: StatusIntroProps): ReactElement {
	return (
		<div className="status-intro" data-tone={tone}>
			<span className="status-intro-signal" aria-hidden="true">
				<Icon size={ICON_SIZE.xxxl} />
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
