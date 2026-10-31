import type { LucideIcon } from 'lucide-react';
import type { ReactElement } from 'react';

import { useDismissibleTooltip } from './useDismissibleTooltip';

// For a button that shows and hides a region next to it.
type ExpandedControls = {
	readonly isExpanded: boolean;
	readonly controls: string;
};

type IconButtonProps = {
	// Both the accessible name and the tooltip, so what is seen and what is heard match.
	readonly label: string;
	readonly icon: LucideIcon;
	readonly expandedControls?: ExpandedControls;
	// For a toggle: whether it is on.
	readonly isPressed?: boolean;
	readonly isDisabled?: boolean;
	readonly onClick: () => void;
};

const ICON_SIZE = 16;

export default function IconButton({ label, icon: Icon, expandedControls, isPressed, isDisabled, onClick }: IconButtonProps): ReactElement {
	const tooltip = useDismissibleTooltip();

	return (
		<button
			type="button"
			className="button button-quiet button-icon"
			aria-label={label}
			aria-expanded={expandedControls?.isExpanded}
			aria-controls={expandedControls?.controls}
			aria-pressed={isPressed}
			disabled={isDisabled}
			data-tooltip={label}
			onClick={onClick}
			{...tooltip}
		>
			<Icon size={ICON_SIZE} aria-hidden="true" />
		</button>
	);
}
