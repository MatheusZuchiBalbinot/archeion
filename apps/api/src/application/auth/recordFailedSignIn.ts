import type { AuditLog, FailedSignIn } from '../shared/auditLog';

export type RecordFailedSignIn = (failure: FailedSignIn) => Promise<void>;

/**
 * Keeps a sign-in that did not check out in the security trail, where a run of them from one
 * network shows. Best effort: the person is already sent back to the sign-in page.
 */
export function buildRecordFailedSignIn(auditLog: Pick<AuditLog, 'recordFailedSignIn'>): RecordFailedSignIn {
	return (failure) => auditLog.recordFailedSignIn(failure);
}
