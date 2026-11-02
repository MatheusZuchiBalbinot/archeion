import { z } from 'zod';

import { API_PATHS, notificationListSchema, type NotificationList } from '@archeion/shared';

import { getJson, requestJson, type ApiResult } from '@/api/client';

const noContentSchema = z.null();

export function listNotifications(): Promise<ApiResult<NotificationList>> {
	return getJson(API_PATHS.notifications, notificationListSchema);
}

// Opening the panel: what is in it stops being new.
export function markNotificationsSeen(): Promise<ApiResult<null>> {
	return requestJson({ method: 'POST', path: API_PATHS.notificationsSeen, schema: noContentSchema });
}
