import { useSearchParams } from 'react-router';

import { nodeIdSchema } from '@archeion/shared';

import { ACTIVITY_FOLDER_PARAM, ACTIVITY_ITEM_PARAM } from '@/constants/archeion';
import type { ActivityScope } from '@/domain/activity/activityScope';

export type ActivityScopeFilter = {
	// Null for the whole drive.
	readonly scope: ActivityScope | null;
	readonly clear: () => void;
};

/**
 * Whose activity the page shows, from the address an item's "Audit" opens: a folder with
 * everything under it, or one item. Cleared, the whole drive's again, the kind of event kept.
 */
export function useActivityScope(): ActivityScopeFilter {
	const [searchParams, setSearchParams] = useSearchParams();
	const folderId = nodeIdSchema.safeParse(searchParams.get(ACTIVITY_FOLDER_PARAM));
	const nodeId = nodeIdSchema.safeParse(searchParams.get(ACTIVITY_ITEM_PARAM));

	function clear(): void {
		const params = new URLSearchParams(searchParams);

		params.delete(ACTIVITY_FOLDER_PARAM);
		params.delete(ACTIVITY_ITEM_PARAM);
		setSearchParams(params, { replace: true });
	}

	if (folderId.success) {
		return { scope: { folderId: folderId.data }, clear };
	}

	if (nodeId.success) {
		return { scope: { nodeId: nodeId.data }, clear };
	}

	return { scope: null, clear };
}
