import type pg from 'pg';

import { buildAuthenticateSession } from './application/auth/authenticateSession';
import { buildCompleteSignIn } from './application/auth/completeSignIn';
import type { IdentityProvider } from './application/auth/identityProvider';
import { buildSignOut, buildSignOutEverywhere } from './application/auth/signOut';
import { buildCreateFolder } from './application/folders/createFolder';
import { buildGetFolderPath } from './application/folders/getFolderPath';
import { buildListFolderChildren } from './application/folders/listFolderChildren';
import { buildUpdateFolder } from './application/folders/updateFolder';
import { createDatabase, isDatabaseReachable } from './infrastructure/database/database';
import { createAccountRepository } from './infrastructure/database/drizzleAccountRepository';
import { createAuditLog } from './infrastructure/database/drizzleAuditLog';
import { createFolderRepository } from './infrastructure/database/drizzleFolderRepository';
import { createSessionRepository } from './infrastructure/database/drizzleSessionRepository';
import type { AppServices } from './interfaces/http/appServices';

export type ServiceDependencies = {
	readonly pool: pg.Pool;
	readonly identityProvider: IdentityProvider;
};

/**
 * Wires the use cases to their real adapters. The tests call it too, with a fake identity provider.
 */
export function buildAppServices(dependencies: ServiceDependencies): AppServices {
	const { pool, identityProvider } = dependencies;
	const database = createDatabase(pool);
	const sessions = createSessionRepository(database);
	const auditLog = createAuditLog(database);
	const folders = createFolderRepository(database);
	const signOutDependencies = { sessions, auditLog };
	const signInDependencies = { accounts: createAccountRepository(database), sessions, auditLog };

	return {
		checkDatabase: () => isDatabaseReachable(pool),
		identityProvider,
		completeSignIn: buildCompleteSignIn(signInDependencies),
		authenticateSession: buildAuthenticateSession(sessions),
		signOut: buildSignOut(signOutDependencies),
		signOutEverywhere: buildSignOutEverywhere(signOutDependencies),
		createFolder: buildCreateFolder(folders),
		listFolderChildren: buildListFolderChildren(folders),
		getFolderPath: buildGetFolderPath(folders),
		updateFolder: buildUpdateFolder(folders),
	};
}
