import { foldText } from '@/lib/foldText';

// What was typed on a list to jump to an item by its name, and when the last key came.
export type TypedPrefix = {
	readonly text: string;
	readonly at: number;
};

// After this long without a key, the next one starts a new name, as in the system's file explorer.
export const TYPE_AHEAD_RESET_MS = 1000;

export const NO_PREFIX: TypedPrefix = { text: '', at: 0 };

/**
 * The prefix once one more character is typed at `now`: added to what came before, or the start of
 * a new one after a pause.
 */
export function typedPrefixAfter(prefix: TypedPrefix, character: string, now: number): TypedPrefix {
	const isPaused = now - prefix.at > TYPE_AHEAD_RESET_MS;

	return { text: isPaused ? character : prefix.text + character, at: now };
}

/**
 * Whether a typed run is still going at `now`, so a space belongs to the name and not to the preview.
 */
export function isTyping(prefix: TypedPrefix, now: number): boolean {
	return prefix.text !== '' && now - prefix.at <= TYPE_AHEAD_RESET_MS;
}

/**
 * The index of the item a typed prefix leads to, from the one at `fromIndex`, wrapping around; null
 * when no name starts with it. Neither case nor accents count. One letter, or the same letter again
 * and again, moves to the next name starting with it, so "r r r" walks through the names with r.
 */
export function typeAheadTarget(names: ReadonlyArray<string>, fromIndex: number, typed: string): number | null {
	const folded = foldText(typed);
	const first = folded.charAt(0);
	const isOneLetterRepeated = folded.replaceAll(first, '') === '';
	const wanted = isOneLetterRepeated ? first : folded;
	const start = isOneLetterRepeated ? fromIndex + 1 : fromIndex;

	for (let step = 0; step < names.length; step += 1) {
		const index = (start + step) % names.length;

		if (foldText(names[index] ?? '').startsWith(wanted)) {
			return index;
		}
	}

	return null;
}
