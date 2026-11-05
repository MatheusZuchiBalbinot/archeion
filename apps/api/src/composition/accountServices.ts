import { buildDeleteAccount } from '../application/account/deleteAccount';
import { buildEndSession } from '../application/account/endSession';
import { buildGetUsage } from '../application/account/getUsage';
import { buildListSecurityEvents } from '../application/account/listSecurityEvents';
import { buildListSessions } from '../application/account/listSessions';
import { buildAuthenticateSession } from '../application/auth/authenticateSession';
import { buildCompleteSignIn } from '../application/auth/completeSignIn';
import { buildSignOut, buildSignOutEverywhere } from '../application/auth/signOut';
import type { AppServices } from '../interfaces/http/appServices';
import type { Adapters, Repositories } from './repositories';

export type AccountServices = Pick<
	AppServices,
	| 'completeSignIn'
	| 'authenticateSession'
	| 'signOut'
	| 'signOutEverywhere'
	| 'getUsage'
	| 'listSessions'
	| 'endSession'
	| 'listSecurityEvents'
	| 'deleteAccount'
>;

export function buildAccountServices(repositories: Repositories, adapters: Adapters): AccountServices {
	const { accounts, accountEraser, auditLog, deletionQueue, sessions, usage } = repositories;
	const sessionTrail = { sessions, auditLog };

	return {
		completeSignIn: buildCompleteSignIn({ accounts, sessions, auditLog }),
		authenticateSession: buildAuthenticateSession(sessions),
		signOut: buildSignOut(sessionTrail),
		signOutEverywhere: buildSignOutEverywhere(sessionTrail),
		getUsage: buildGetUsage(usage),
		listSessions: buildListSessions(sessions),
		endSession: buildEndSession(sessionTrail),
		listSecurityEvents: buildListSecurityEvents(auditLog),
		deleteAccount: buildDeleteAccount({ accounts: accountEraser, deletionQueue, storage: adapters.storage, auditLog }),
	};
}
