import { buildDeleteAccount } from '../application/account/deleteAccount';
import { buildEndOtherSessions } from '../application/account/endOtherSessions';
import { buildEndSession } from '../application/account/endSession';
import { buildGetUsage } from '../application/account/getUsage';
import { buildLabelSession } from '../application/account/labelSession';
import { buildListSecurityEvents } from '../application/account/listSecurityEvents';
import { buildListSessions } from '../application/account/listSessions';
import type { AccountMailer } from '../application/auth/accountMailer';
import { buildAuthenticateSession } from '../application/auth/authenticateSession';
import { buildChangePassword } from '../application/auth/changePassword';
import { buildCompleteSignIn } from '../application/auth/completeSignIn';
import { buildConfirmEmail } from '../application/auth/confirmEmail';
import { buildConfirmEmailChange } from '../application/auth/confirmEmailChange';
import { buildReauthenticate } from '../application/auth/reauthenticate';
import { buildRecordFailedSignIn } from '../application/auth/recordFailedSignIn';
import { buildRequestEmailChange } from '../application/auth/requestEmailChange';
import { buildRequestPasswordReset } from '../application/auth/requestPasswordReset';
import { buildResetPassword } from '../application/auth/resetPassword';
import { buildSignInToDemo } from '../application/auth/signInToDemo';
import { buildSignInWithPassword } from '../application/auth/signInWithPassword';
import { buildSignOut, buildSignOutEverywhere } from '../application/auth/signOut';
import { buildSignUp } from '../application/auth/signUp';
import type { AppServices } from '../interfaces/http/appServices';
import type { Adapters, Repositories } from './repositories';

export type AccountServices = Pick<
	AppServices,
	| 'signUp'
	| 'confirmEmail'
	| 'signInWithPassword'
	| 'signInToDemo'
	| 'requestPasswordReset'
	| 'resetPassword'
	| 'confirmEmailChange'
	| 'reauthenticate'
	| 'changePassword'
	| 'requestEmailChange'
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

type AccountAdapters = Pick<Adapters, 'storage' | 'failureLog' | 'passwords' | 'clock'> & {
	// Already held to a few emails an hour per address.
	readonly mailer: AccountMailer;
};

export function buildAccountServices(repositories: Repositories, adapters: AccountAdapters): AccountServices {
	const { accounts, accountLinks, auditLog, deletionQueue, sessions, usage, transact, atomically } = repositories;
	const { passwords, clock, mailer, failureLog } = adapters;
	const sessionTrail = { transact, atomically };
	const emailing = { mailer, failureLog };
	const passwordCheck = { accounts, passwords };
	const completeSignIn = buildCompleteSignIn({ transact });

	return {
		signUp: buildSignUp({ accounts, accountLinks, passwords, ...emailing }),
		confirmEmail: buildConfirmEmail({ atomically }),
		signInWithPassword: buildSignInWithPassword({ accounts, passwords, completeSignIn, clock }),
		signInToDemo: buildSignInToDemo({ accounts, completeSignIn }),
		requestPasswordReset: buildRequestPasswordReset({ accounts, transact, ...emailing }),
		resetPassword: buildResetPassword({ atomically, passwords, ...emailing }),
		confirmEmailChange: buildConfirmEmailChange({ atomically, ...emailing }),
		reauthenticate: buildReauthenticate({ ...passwordCheck, sessions, clock }),
		changePassword: buildChangePassword({ ...passwordCheck, transact, clock, ...emailing }),
		requestEmailChange: buildRequestEmailChange({ ...passwordCheck, transact, ...emailing }),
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
		deleteAccount: buildDeleteAccount({ transact, deletionQueue, storage: adapters.storage, failureLog }),
	};
}
