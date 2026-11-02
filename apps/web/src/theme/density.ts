import { STORAGE_KEYS } from '@/constants/storageKeys';

// How much room each row of a list takes: the mock's spacing, or tighter for long lists.
export type Density = 'comfortable' | 'compact';

export function readStoredDensity(): Density {
	try {
		return localStorage.getItem(STORAGE_KEYS.density) === 'compact' ? 'compact' : 'comfortable';
	} catch {
		// Blocked storage: the default spacing.
		return 'comfortable';
	}
}

/**
 * Applies the density to <html>, where the stylesheet reads it; the default leaves the attribute
 * off. Called before the first render too, so the list never jumps to the other spacing.
 */
export function applyDensity(density: Density): void {
	if (density === 'comfortable') {
		delete document.documentElement.dataset['density'];

		return;
	}

	document.documentElement.dataset['density'] = density;
}

export function storeDensity(density: Density): void {
	try {
		if (density === 'comfortable') {
			localStorage.removeItem(STORAGE_KEYS.density);

			return;
		}

		localStorage.setItem(STORAGE_KEYS.density, density);
	} catch {
		// Blocked storage: the choice lasts until the page closes.
	}
}
