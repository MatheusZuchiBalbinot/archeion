import { createContext, useContext } from 'react';

import type { SpotlightMark } from '@/domain/layout/spotlight';

export type SpotlightApi = {
	// Waiting for a list that holds one of its candidates.
	readonly mark: SpotlightMark | null;
	// Lit up right now, for a moment.
	readonly litId: string | null;
	// Nearest first: a folder, then the folders above it.
	readonly markItems: (candidateIds: ReadonlyArray<string>) => void;
	readonly light: (id: string) => void;
};

export const SpotlightContext = createContext<SpotlightApi | null>(null);

/**
 * Points out an item when it shows up in a list: the folder the person came back from, the file
 * they closed in the preview, the file an upload just finished.
 */
export function useSpotlight(): SpotlightApi {
	const api = useContext(SpotlightContext);

	if (api === null) {
		throw new Error('useSpotlight must be used inside SpotlightProvider');
	}

	return api;
}
