import { useState } from 'react';

export type DetailsPanel = {
	readonly isOpen: boolean;
	// The item picked from its menu; null shows the single selected item, or the folder on screen.
	readonly pickedId: string | null;
	readonly show: (nodeId: string) => void;
	readonly toggle: () => void;
	readonly close: () => void;
};

type PanelState = { isOpen: false } | { isOpen: true; pickedId: string | null };

/**
 * Whether the details panel is open, and on what.
 */
export function useDetailsPanel(): DetailsPanel {
	const [state, setState] = useState<PanelState>({ isOpen: false });

	return {
		isOpen: state.isOpen,
		pickedId: state.isOpen ? state.pickedId : null,
		show: (nodeId) => setState({ isOpen: true, pickedId: nodeId }),
		toggle: () => setState(state.isOpen ? { isOpen: false } : { isOpen: true, pickedId: null }),
		close: () => setState({ isOpen: false }),
	};
}
