import { STORAGE_KEYS } from '@/app/storageKeys';

// "system" follows the operating system's light or dark setting.
export type ThemeChoice = 'system' | 'light' | 'dark';

export const THEME_CHOICES: ReadonlyArray<ThemeChoice> = ['system', 'light', 'dark'];

export function isThemeChoice(value: unknown): value is ThemeChoice {
	return THEME_CHOICES.some((choice) => choice === value);
}

export function readStoredTheme(): ThemeChoice {
	try {
		const stored = localStorage.getItem(STORAGE_KEYS.theme);

		return isThemeChoice(stored) ? stored : 'system';
	} catch {
		// Blocked storage: follow the system.
		return 'system';
	}
}

/**
 * Applies the choice to <html>, where the stylesheet reads it; "system" leaves the attribute off.
 * Called before the first render too, so the page never flashes the other theme.
 */
export function applyTheme(choice: ThemeChoice): void {
	if (choice === 'system') {
		delete document.documentElement.dataset['theme'];

		return;
	}

	document.documentElement.dataset['theme'] = choice;
}

export function storeTheme(choice: ThemeChoice): void {
	try {
		if (choice === 'system') {
			localStorage.removeItem(STORAGE_KEYS.theme);

			return;
		}

		localStorage.setItem(STORAGE_KEYS.theme, choice);
	} catch {
		// Blocked storage: the choice lasts until the page closes.
	}
}
