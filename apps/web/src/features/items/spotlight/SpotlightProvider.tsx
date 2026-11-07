import { useCallback, useEffect, useMemo, useState, type ReactElement, type ReactNode } from 'react';

import type { SpotlightMark } from './spotlight/spotlight';
import { SpotlightContext, type SpotlightApi } from './spotlightContext';

type SpotlightProviderProps = {
	readonly children: ReactNode;
};

// As long as the highlight's fade in CSS (`spotlight` in items.css).
const LIT_MS = 2_400;

export default function SpotlightProvider({ children }: SpotlightProviderProps): ReactElement {
	const [mark, setMark] = useState<SpotlightMark | null>(null);
	const [litId, setLitId] = useState<string | null>(null);
	const markItems = useCallback((candidateIds: ReadonlyArray<string>) => {
		setMark({ candidateIds, markedAt: Date.now(), isLeftBehind: false });
	}, []);
	const markLeftBehind = useCallback((candidateIds: ReadonlyArray<string>) => {
		setMark({ candidateIds, markedAt: Date.now(), isLeftBehind: true });
	}, []);
	const forgetLeftBehind = useCallback(() => {
		setMark((current) => (current?.isLeftBehind === true ? null : current));
	}, []);
	const light = useCallback((id: string) => {
		setMark(null);
		setLitId(id);
	}, []);
	const api = useMemo<SpotlightApi>(
		() => ({ mark, litId, markItems, markLeftBehind, forgetLeftBehind, light }),
		[mark, litId, markItems, markLeftBehind, forgetLeftBehind, light],
	);

	useEffect(() => {
		if (litId === null) {
			return undefined;
		}

		const timer = window.setTimeout(() => setLitId(null), LIT_MS);

		return () => window.clearTimeout(timer);
	}, [litId]);

	return <SpotlightContext value={api}>{children}</SpotlightContext>;
}
