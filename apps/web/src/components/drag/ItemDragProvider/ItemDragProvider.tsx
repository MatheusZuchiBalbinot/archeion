import { useCallback, useMemo, useState, type ReactElement, type ReactNode } from 'react';

import type { NodeDto } from '@archeion/shared';

import { ItemDragContext } from '../dragContext/dragContext';

type ItemDragProviderProps = {
	readonly children: ReactNode;
};

export default function ItemDragProvider({ children }: ItemDragProviderProps): ReactElement {
	const [dragged, setDragged] = useState<ReadonlyArray<NodeDto>>([]);
	const start = useCallback((nodes: ReadonlyArray<NodeDto>) => setDragged(nodes), []);
	const end = useCallback(() => setDragged([]), []);
	const drag = useMemo(() => ({ dragged, start, end }), [dragged, start, end]);

	return <ItemDragContext value={drag}>{children}</ItemDragContext>;
}
