import { useState, type KeyboardEvent } from 'react';

import { KEY } from '@/constants/archeion';

export type DismissibleTooltip = {
	readonly 'data-tooltip-dismissed': '' | undefined;
	readonly onMouseLeave: () => void;
	readonly onBlur: () => void;
	readonly onKeyDown: (event: KeyboardEvent<HTMLElement>) => void;
};

/**
 * Props for an element with a `data-tooltip`: Escape hides the tooltip without moving the pointer
 * or focus (WCAG 1.4.13), and it comes back the next time the element is hovered or focused.
 */
export function useDismissibleTooltip(): DismissibleTooltip {
	const [isDismissed, setIsDismissed] = useState(false);

	function handleKeyDown(event: KeyboardEvent<HTMLElement>): void {
		if (event.key !== KEY.escape) {
			return;
		}

		setIsDismissed(true);
	}

	return {
		'data-tooltip-dismissed': isDismissed ? '' : undefined,
		onMouseLeave: () => setIsDismissed(false),
		onBlur: () => setIsDismissed(false),
		onKeyDown: handleKeyDown,
	};
}
