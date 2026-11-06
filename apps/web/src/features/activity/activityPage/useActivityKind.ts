import { useSearchParams } from 'react-router';

import { activityKindSchema, type ActivityKind } from '@archeion/shared';

import { ACTIVITY_KIND_PARAM } from '@/constants/archeion';

export type ActivityKindFilter = {
	readonly kind: ActivityKind | null;
	readonly setKind: (kind: ActivityKind | null) => void;
};

/**
 * The kind of event the activity page shows, kept in the address so a reload or a shared link
 * keeps it. Replaced, not pushed: Back leaves the page.
 */
export function useActivityKind(): ActivityKindFilter {
	const [searchParams, setSearchParams] = useSearchParams();
	const parsed = activityKindSchema.safeParse(searchParams.get(ACTIVITY_KIND_PARAM));
	const kind = parsed.success ? parsed.data : null;

	function setKind(next: ActivityKind | null): void {
		setSearchParams(withKind(searchParams, next), { replace: true });
	}

	return { kind, setKind };
}

function withKind(current: URLSearchParams, kind: ActivityKind | null): URLSearchParams {
	const params = new URLSearchParams(current);

	if (kind === null) {
		params.delete(ACTIVITY_KIND_PARAM);

		return params;
	}

	params.set(ACTIVITY_KIND_PARAM, kind);

	return params;
}
