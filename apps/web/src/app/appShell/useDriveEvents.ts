import { useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';

import type { MeResponse } from '@archeion/shared';

import { createDriveRefresher, refreshKeysOf, RESYNC_KEYS } from '@/api/drive/driveChangeRefresh';
import { driveEvents } from '@/api/drive/driveEventsApi';

/**
 * Whatever changes the drive (another tab, the worker copying a folder, the assistant's confirmed proposals): one
 * stream per signed-in person, none signed out.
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
		const disconnect = driveEvents.connect({
			onChange: (change) => refresher.refresh(refreshKeysOf(change)),
			onResync: () => refresher.refresh(RESYNC_KEYS),
		});

		return () => {
			disconnect();
			refresher.stop();
		};
	}, [queryClient, userId]);
}
