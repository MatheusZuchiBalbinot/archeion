import { buildDeleteAccount } from '../application/account/deleteAccount';
import { buildEndOtherSessions } from '../application/account/endOtherSessions';
import { buildEndSession } from '../application/account/endSession';
import { buildGetUsage } from '../application/account/getUsage';
import { buildLabelSession } from '../application/account/labelSession';
import { buildListSecurityEvents } from '../application/account/listSecurityEvents';
import { buildListSessions } from '../application/account/listSessions';
import { buildAuthenticateSession } from '../application/auth/authenticateSession';
import { buildCompleteSignIn } from '../application/auth/completeSignIn';
import { buildRecordFailedSignIn } from '../application/auth/recordFailedSignIn';
import { buildSignOut, buildSignOutEverywhere } from '../application/auth/signOut';
import type { AppServices } from '../interfaces/http/appServices';
import type { Adapters, Repositories } from './repositories';

export type AccountServices = Pick<
	AppServices,
	| 'completeSignIn'
	| 'recordFailedSignIn'
	| 'authenticateSession'
	| 'signOut'
	| 'signOutEverywhere'
	| 'getUsage'
	| 'listSessions'
	| 'endSession'
	| 'labelSession'
	| 'endOtherSessions'
	| 'listSecurityEvents'
	| 'deleteAccount'
>;

export function buildAccountServices(repositories: Repositories, adapters: Pick<Adapters, 'storage' | 'failureLog'>): AccountServices {
	const { accounts, auditLog, deletionQueue, sessions, usage, transact, atomically } = repositories;
	const sessionTrail = { transact, atomically };

	return {
		completeSignIn: buildCompleteSignIn({ accounts, transact }),
		recordFailedSignIn: buildRecordFailedSignIn(auditLog),
		authenticateSession: buildAuthenticateSession(sessions),
		signOut: buildSignOut(sessionTrail),
		signOutEverywhere: buildSignOutEverywhere(sessionTrail),
		getUsage: buildGetUsage(usage),
		listSessions: buildListSessions(sessions),
		endSession: buildEndSession({ transact }),
		labelSession: buildLabelSession(sessions),
		endOtherSessions: buildEndOtherSessions({ transact }),
		listSecurityEvents: buildListSecurityEvents(auditLog),
		deleteAccount: buildDeleteAccount({ transact, deletionQueue, storage: adapters.storage, failureLog: adapters.failureLog }),
	};
}
