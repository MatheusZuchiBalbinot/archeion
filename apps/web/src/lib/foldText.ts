// Combining marks, which NFD splits off the letters they sit on.
const DIACRITICS = /\p{Diacritic}/gu;

/**
 * Text for comparing as people type: lowercase and without accents, so "financas" finds
 * "Finanças".
 */
export function foldText(text: string): string {
	return text.normalize('NFD').replace(DIACRITICS, '').toLowerCase();
}
