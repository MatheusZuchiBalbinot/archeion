import { eq, sql } from 'drizzle-orm';

import type { UserId } from '@archeion/shared';

import type { NotificationState } from '../../application/notifications/notificationState';
import type { Database } from './database';
import { users } from './schema';

export function createNotificationState(database: Database): NotificationState {
	return { seenAt, markSeen };

	async function seenAt(ownerId: UserId): Promise<Date | null> {
		const [row] = await database.select({ seenAt: users.notificationsSeenAt }).from(users).where(eq(users.id, ownerId));

		return row?.seenAt ?? null;
	}

	async function markSeen(ownerId: UserId): Promise<void> {
		await database
			.update(users)
			.set({ notificationsSeenAt: sql`now()` })
			.where(eq(users.id, ownerId));
	}
}
