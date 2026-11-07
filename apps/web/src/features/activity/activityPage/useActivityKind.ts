import { useSearchParams } from 'react-router';

import { activityFilterSchema, type ActivityFilter } from '@archeion/shared';

import { ACTIVITY_KIND_PARAM } from '@/constants/archeion';

export type ActivityKindFilter = {
	// A group of events, or a single kind of event.
	readonly kind: ActivityFilter | null;
	readonly setKind: (kind: ActivityFilter | null) => void;
};

/**
 * What the activity page shows, kept in the address so a reload or a shared link keeps it.
 * Replaced, not pushed: Back leaves the page.
 */
export function useActivityKind(): ActivityKindFilter {
	const [searchParams, setSearchParams] = useSearchParams();
	const parsed = activityFilterSchema.safeParse(searchParams.get(ACTIVITY_KIND_PARAM));
	const kind = parsed.success ? parsed.data : null;

	function setKind(next: ActivityFilter | null): void {
		setSearchParams(withKind(searchParams, next), { replace: true });
	}

	return { kind, setKind };
}

function withKind(current: URLSearchParams, kind: ActivityFilter | null): URLSearchParams {
	const params = new URLSearchParams(current);

	if (kind === null) {
		params.delete(ACTIVITY_KIND_PARAM);

		return params;
	}

	params.set(ACTIVITY_KIND_PARAM, kind);

	return params;
}
