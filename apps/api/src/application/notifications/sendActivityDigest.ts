import { MS_PER_DAY, NOTIFICATION_KIND, type NotificationKind } from '@archeion/shared';

import type { User } from '../../domain/users/user';
import type { Clock } from '../shared/clock';
import type { EmailSender } from './emailSender';
import { readNotifications } from './listNotifications';
import type { NotificationReads } from './notificationReads';
import type { Notification } from './notifications';

export type SendActivityDigestDependencies = {
	readonly views: NotificationReads;
	readonly emails: EmailSender;
	readonly clock: Clock;
};

export type SendActivityDigestInput = {
	readonly owner: User;
};

// True when an email went out, false when there was nothing to tell.
export type SendActivityDigest = (input: SendActivityDigestInput) => Promise<boolean>;

// Sent once a day: each digest tells the day since the one before.
const DIGEST_PERIOD_MS = MS_PER_DAY;

const HAPPENED_KINDS: ReadonlySet<NotificationKind> = new Set([
	NOTIFICATION_KIND.linkOpened,
	NOTIFICATION_KIND.filesReceived,
	NOTIFICATION_KIND.albumOpened,
]);

/**
 * The owner's day in one email, from the same notices the panel and the assistant read. Nothing to
 * tell sends nothing: an empty digest every day teaches people to ignore it.
 */
export function buildSendActivityDigest({ views, emails, clock }: SendActivityDigestDependencies): SendActivityDigest {
	return async function sendActivityDigest({ owner }: SendActivityDigestInput): Promise<boolean> {
		const now = clock();
		const since = new Date(now.getTime() - DIGEST_PERIOD_MS);
		const notices = await readNotifications(views, { ownerId: owner.id, since, now });

		if (notices.length === 0) {
			return false;
		}

		const happened = notices.filter(hasHappened);
		const upcoming = notices.filter((notice) => !hasHappened(notice));

		await emails.sendActivityDigest({ to: owner.email, since, happened, upcoming });

		return true;
	};
}

function hasHappened(notice: Notification): boolean {
	return HAPPENED_KINDS.has(notice.kind);
}
