import type { SessionId, UserId } from '@archeion/shared';

import { NotFoundError } from '../../domain/errors';
import type { SessionRepository } from '../auth/ports';

export type LabelSessionInput = {
	readonly ownerId: UserId;
	readonly sessionId: SessionId;
	// Null takes the name away.
	readonly label: string | null;
};

export type LabelSession = (input: LabelSessionInput) => Promise<void>;

/**
 * Names one of the person's sessions, so the list of where they are signed in says which is which
 * without the app keeping an address or a device. One ended, or someone else's, is the same 404.
 */
export function buildLabelSession(sessions: SessionRepository): LabelSession {
	return async function labelSession(input: LabelSessionInput): Promise<void> {
		const isLabeled = await sessions.labelForUser(input.ownerId, input.sessionId, input.label);

		if (!isLabeled) {
			throw new NotFoundError('Session not found');
		}
	};
}
