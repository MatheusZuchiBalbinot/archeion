import { useCallback, useMemo, useState, type ReactElement, type ReactNode } from 'react';

import { sortDirectionSchema, sortFieldSchema } from '@archeion/shared';

import { STORAGE_KEYS } from '@/app/storageKeys';
import { DEFAULT_ORDER, type ChildrenOrder } from '@/domain/childrenOrder';

import { isViewMode, ViewModeContext, type ViewMode } from './viewMode';

type ViewModeProviderProps = {
	readonly children: ReactNode;
};

const DEFAULT_VIEW_MODE: ViewMode = 'list';
// The order as stored: "modified:desc".
const ORDER_SEPARATOR = ':';

export default function ViewModeProvider({ children }: ViewModeProviderProps): ReactElement {
	const [viewMode, setViewModeState] = useState<ViewMode>(readStoredViewMode);
	const [order, setOrderState] = useState<ChildrenOrder>(readStoredOrder);
	const setViewMode = useCallback((next: ViewMode) => {
		setViewModeState(next);
		store(STORAGE_KEYS.viewMode, next);
	}, []);
	const setOrder = useCallback((next: ChildrenOrder) => {
		setOrderState(next);
		store(STORAGE_KEYS.order, `${next.field}${ORDER_SEPARATOR}${next.direction}`);
	}, []);
	// Stable while nothing changes, so the pages that read it do not re-render for nothing.
	const api = useMemo(() => ({ viewMode, setViewMode, order, setOrder }), [viewMode, setViewMode, order, setOrder]);

	return <ViewModeContext value={api}>{children}</ViewModeContext>;
}

function readStoredViewMode(): ViewMode {
	const stored = readStored(STORAGE_KEYS.viewMode);

	return isViewMode(stored) ? stored : DEFAULT_VIEW_MODE;
}

// Whatever is stored is checked before use: storage is the person's to edit.
function readStoredOrder(): ChildrenOrder {
	const [field, direction] = (readStored(STORAGE_KEYS.order) ?? '').split(ORDER_SEPARATOR);
	const parsedField = sortFieldSchema.safeParse(field);
	const parsedDirection = sortDirectionSchema.safeParse(direction);

	if (!parsedField.success || !parsedDirection.success) {
		return DEFAULT_ORDER;
	}

	return { field: parsedField.data, direction: parsedDirection.data };
}

function readStored(key: string): string | null {
	try {
		return localStorage.getItem(key);
	} catch {
		// Blocked storage (private mode, a policy): start from the defaults.
		return null;
	}
}

function store(key: string, value: string): void {
	try {
		localStorage.setItem(key, value);
	} catch {
		// Blocked storage: the choice then lasts until the page closes.
	}
}
