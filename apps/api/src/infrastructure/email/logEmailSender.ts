import type { NotificationKind } from '@archeion/shared';

import type { ActivityDigest, EmailSender } from '../../application/notifications/emailSender';
import type { Notification } from '../../application/notifications/notifications';

// The part of a logger the emails go to; pino's fits.
export type EmailLogger = {
	info(fields: object, message: string): void;
};

const MESSAGE = 'email not sent: no provider set up';

/**
 * Stands in for an email provider: each email becomes a log line with how many notices of each kind
 * it holds. Never the address nor a name, which a log must not keep.
 */
export function createLogEmailSender(logger: EmailLogger): EmailSender {
	return {
		sendActivityDigest(digest: ActivityDigest): Promise<void> {
			logger.info({ email: 'activity_digest', happened: countByKind(digest.happened), upcoming: countByKind(digest.upcoming) }, MESSAGE);

			return Promise.resolve();
		},
	};
}

function countByKind(notices: ReadonlyArray<Notification>): Partial<Record<NotificationKind, number>> {
	const counts: Partial<Record<NotificationKind, number>> = {};

	for (const notice of notices) {
		counts[notice.kind] = (counts[notice.kind] ?? 0) + 1;
	}

	return counts;
}
