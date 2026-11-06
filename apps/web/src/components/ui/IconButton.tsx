import type { LucideIcon } from 'lucide-react';
import type { ReactElement, Ref } from 'react';

import { ICON_SIZE } from '@/constants/archeion';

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
	// For the focus to come back to it, as when a drawer it opened closes.
	readonly ref?: Ref<HTMLButtonElement>;
};

export default function IconButton({ label, icon: Icon, expandedControls, isPressed, isDisabled, onClick, ref }: IconButtonProps): ReactElement {
	const tooltip = useDismissibleTooltip();

	return (
		<button
			ref={ref}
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
			<Icon size={ICON_SIZE.md} aria-hidden="true" />
		</button>
	);
}
