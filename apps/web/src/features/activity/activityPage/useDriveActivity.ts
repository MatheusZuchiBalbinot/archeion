import type { ActivityFilter, DriveActivityPage } from '@archeion/shared';

import { listDriveActivity } from '@/api/drive/viewsApi';
import { QUERY_KEYS } from '@/api/queryKeys';
import { usePagedList, type PagedList } from '@/api/usePagedList';
import type { ActivityScope } from '@/domain/activity/activityScope';

export type DriveActivity = PagedList<DriveActivityPage>;

/** Under the `folders` key: any change to the drive adds its line. */
export function useDriveActivity(kind: ActivityFilter | null, scope: ActivityScope | null): DriveActivity {
	return usePagedList({
		queryKey: QUERY_KEYS.driveActivity(kind, scope),
		fetchPage: (cursor) => listDriveActivity(cursor, kind, scope),
	});
}
