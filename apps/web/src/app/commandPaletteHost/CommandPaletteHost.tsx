import { useState, type ReactElement } from 'react';

import CommandPalette from '../commandPalette/CommandPalette';
import { useOpenPaletteKey } from './useOpenPaletteKey';

export default function CommandPaletteHost(): ReactElement | null {
	const [isOpen, setIsOpen] = useState(false);

	useOpenPaletteKey(() => setIsOpen(true));

	return isOpen ? <CommandPalette onClose={() => setIsOpen(false)} /> : null;
}
