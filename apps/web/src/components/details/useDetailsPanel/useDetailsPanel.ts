import { useState } from 'react';

import { useViewMode } from '@/components/viewMode/viewMode/viewMode';

export type DetailsPanel = {
	readonly isOpen: boolean;
	// The item picked from its menu; null shows the single selected item, or the folder on screen.
	readonly pickedId: string | null;
	readonly show: (nodeId: string) => void;
	readonly toggle: () => void;
	readonly close: () => void;
};

/**
 * Whether the details panel is open, and on what. Open or closed is the person's choice and holds
 * on every page (and after a reload) until they change it; the item picked is this page's own.
 */
export function useDetailsPanel(): DetailsPanel {
	const { isDetailsOpen, setDetailsOpen } = useViewMode();
	const [pickedId, setPickedId] = useState<string | null>(null);

	function show(nodeId: string): void {
		setPickedId(nodeId);
		setDetailsOpen(true);
	}

	function toggle(): void {
		setPickedId(null);
		setDetailsOpen(!isDetailsOpen);
	}

	function close(): void {
		setPickedId(null);
		setDetailsOpen(false);
	}

	return { isOpen: isDetailsOpen, pickedId: isDetailsOpen ? pickedId : null, show, toggle, close };
}
