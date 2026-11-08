// The keyboard keys the app reacts to, as `KeyboardEvent.key` spells them. The letters are the ones
// pressed with a modifier or inside a list, named by what they do.

export const KEY = {
	arrowDown: 'ArrowDown',
	arrowLeft: 'ArrowLeft',
	arrowRight: 'ArrowRight',
	arrowUp: 'ArrowUp',
	backspace: 'Backspace',
	delete: 'Delete',
	end: 'End',
	enter: 'Enter',
	escape: 'Escape',
	f2: 'F2',
	home: 'Home',
	pageDown: 'PageDown',
	pageUp: 'PageUp',
	save: 's',
	selectAll: 'a',
	space: ' ',
	tab: 'Tab',
	toggleSelection: 'x',
} as const;
