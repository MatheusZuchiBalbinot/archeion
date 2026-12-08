import { useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';

import type { MeResponse } from '@archeion/shared';

import { createDriveRefresher, refreshKeysOf, RESYNC_KEYS } from '@/api/drive/driveChangeRefresh';
import { driveEvents, type DriveEventHandlers } from '@/api/drive/driveEventsApi';

/**
 * Keeps what the page shows in step with the drive whatever changes it (another tab, the worker
 * copying a folder, the assistant's confirmed proposals), through the API's event stream: one stream
 * per signed-in person, none signed out.
 */
export function useDriveEvents(user: MeResponse | null): void {
	const queryClient = useQueryClient();
	// The id, not the object: a fresh `/api/me` answer for the same person keeps the stream open.
	const userId = user?.id ?? null;

	useEffect(() => {
		if (userId === null) {
			return undefined;
		}

		const refresher = createDriveRefresher(queryClient);
		const handlers: DriveEventHandlers = {
			onChange: (change) => refresher.refresh(refreshKeysOf(change)),
			onResync: () => refresher.refresh(RESYNC_KEYS),
		};
		const disconnect = driveEvents.connect(handlers);

		return () => {
			disconnect();
			refresher.stop();
		};
	}, [queryClient, userId]);
}
