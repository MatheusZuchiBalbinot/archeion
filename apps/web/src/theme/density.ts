import { DENSITY, STORAGE_KEYS } from '@/constants/archeion';
import { readPreference, removePreference, writePreference } from '@/lib/preferenceStorage';

// How much room each row of a list takes: the mock's spacing, or tighter for long lists.
export type Density = 'comfortable' | 'compact';

export function readStoredDensity(): Density {
	return readPreference(STORAGE_KEYS.density) === DENSITY.compact ? 'compact' : 'comfortable';
}

/**
 * Applies the density to <html>, where the stylesheet reads it; the default leaves the attribute
 * off. Called before the first render too, so the list never jumps to the other spacing.
 */
export function applyDensity(density: Density): void {
	if (density === DENSITY.comfortable) {
		delete document.documentElement.dataset['density'];

		return;
	}

	document.documentElement.dataset['density'] = density;
}

export function storeDensity(density: Density): void {
	if (density === DENSITY.comfortable) {
		removePreference(STORAGE_KEYS.density);

		return;
	}

	writePreference(STORAGE_KEYS.density, density);
}
