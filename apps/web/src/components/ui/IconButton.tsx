import type { LucideIcon } from 'lucide-react';
import type { ReactElement } from 'react';

import { useDismissibleTooltip } from './useDismissibleTooltip';

type IconButtonProps = {
	// Both the accessible name and the tooltip, so what is seen and what is heard match.
	readonly label: string;
	readonly icon: LucideIcon;
	readonly onClick: () => void;
};

const ICON_SIZE = 16;

export default function IconButton({ label, icon: Icon, onClick }: IconButtonProps): ReactElement {
	const tooltip = useDismissibleTooltip();

	return (
		<button type="button" className="button button-quiet button-icon" aria-label={label} data-tooltip={label} onClick={onClick} {...tooltip}>
			<Icon size={ICON_SIZE} aria-hidden="true" />
		</button>
	);
}
