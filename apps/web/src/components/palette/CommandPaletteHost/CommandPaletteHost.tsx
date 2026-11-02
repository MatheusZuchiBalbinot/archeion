import { useEffect, useState, type ReactElement } from 'react';

import CommandPalette from '../CommandPalette/CommandPalette';

/**
 * Ctrl+K (Cmd+K on a Mac) opens the palette from anywhere, typing in a field included: a
 * combination, not a single key, so it never gets in the way of text.
 */
export default function CommandPaletteHost(): ReactElement | null {
	const [isOpen, setIsOpen] = useState(false);

	useEffect(() => {
		function handleKeyDown(event: KeyboardEvent): void {
			const isOpenCombination = event.key.toLowerCase() === 'k' && (event.ctrlKey || event.metaKey);

			if (!isOpenCombination) {
				return;
			}

			event.preventDefault();
			setIsOpen(true);
		}

		document.addEventListener('keydown', handleKeyDown);

		return () => document.removeEventListener('keydown', handleKeyDown);
	}, []);

	return isOpen ? <CommandPalette onClose={() => setIsOpen(false)} /> : null;
}
