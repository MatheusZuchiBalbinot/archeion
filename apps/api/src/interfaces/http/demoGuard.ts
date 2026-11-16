import type { FastifyInstance, FastifyRequest } from 'fastify';

import { API_PATHS } from '@archeion/shared';

import { DemoRestrictedError } from '../../domain/errors';
import { isDemoAccount } from '../../domain/users/demoAccount';

// What the shared demonstration cannot do, by method and route template: anything public (it would
// outlive the visit and be served from the app's name), and ending the account or other visitors'
// sessions. A new kind of public link joins this list.
const CLOSED_TO_DEMO: ReadonlySet<string> = new Set([
	`POST ${API_PATHS.fileShareLinks}`,
	`POST ${API_PATHS.folderUploadLinks}`,
	`POST ${API_PATHS.collectionAlbumLinks}`,
	`POST ${API_PATHS.folderFolderLinks}`,
	`DELETE ${API_PATHS.me}`,
	`POST ${API_PATHS.signOutEverywhere}`,
	`DELETE ${API_PATHS.meOtherSessions}`,
	`DELETE ${API_PATHS.meSession}`,
]);

/**
 * Inside the session scope, after `requireSession`: the demonstration account gets
 * `demo_restricted` for the routes above, whatever their own checks would say.
 */
export function refuseClosedToDemo(scope: FastifyInstance): void {
	scope.addHook('preHandler', checkDemo);

	async function checkDemo(request: FastifyRequest): Promise<void> {
		const isDemo = request.currentUser !== null && isDemoAccount(request.currentUser);

		if (!isDemo) {
			return;
		}

		if (CLOSED_TO_DEMO.has(`${request.method} ${request.routeOptions.url ?? ''}`)) {
			throw new DemoRestrictedError('Closed to the demonstration account');
		}
	}
}
