import type { FastifyInstance, FastifyRequest } from 'fastify';

import { API_PATHS } from '@archeion/shared';

import { DemoRestrictedError } from '../../domain/errors';
import { isDemoAccount } from '../../domain/users/demoAccount';

const SAFE_METHODS: ReadonlySet<string> = new Set(['GET', 'HEAD', 'OPTIONS']);

// What the shared demonstration may change, by method and route template: the drive itself, which
// the hourly reset puts back. Anything else that changes state is closed to it, so a new route stays
// closed until someone decides it is safe here: anything public (it would outlive the visit and be
// served from the app's name), the links' own settings, and ending the account or touching the
// other visitors' sessions.
export const OPEN_TO_DEMO: ReadonlySet<string> = new Set([
	`POST ${API_PATHS.meSamples}`,
	`POST ${API_PATHS.folders}`,
	`PATCH ${API_PATHS.node}`,
	`POST ${API_PATHS.nodesMove}`,
	`PUT ${API_PATHS.folderColor}`,
	`POST ${API_PATHS.uploads}`,
	`POST ${API_PATHS.uploadComplete}`,
	`DELETE ${API_PATHS.upload}`,
	`POST ${API_PATHS.fileAccess}`,
	`POST ${API_PATHS.fileUploads}`,
	`POST ${API_PATHS.nodeCopy}`,
	`POST ${API_PATHS.nodesTrash}`,
	`POST ${API_PATHS.nodeTrash}`,
	`POST ${API_PATHS.trashRestore}`,
	`POST ${API_PATHS.trashEmpty}`,
	`POST ${API_PATHS.trashDelete}`,
	`PUT ${API_PATHS.nodeStar}`,
	`DELETE ${API_PATHS.nodeStar}`,
	`POST ${API_PATHS.nodesStar}`,
	`POST ${API_PATHS.collections}`,
	`POST ${API_PATHS.folderCollection}`,
	`PATCH ${API_PATHS.collection}`,
	`DELETE ${API_PATHS.collection}`,
	`PUT ${API_PATHS.collectionItem}`,
	`DELETE ${API_PATHS.collectionItem}`,
	`POST ${API_PATHS.collectionItemMove}`,
	`PUT ${API_PATHS.collectionCover}`,
	`POST ${API_PATHS.nodeNotes}`,
	`DELETE ${API_PATHS.note}`,
	`POST ${API_PATHS.fileFields}`,
	`POST ${API_PATHS.documentsRead}`,
	`POST ${API_PATHS.folderRewind}`,
	`POST ${API_PATHS.fileVersionRestore}`,
	`DELETE ${API_PATHS.fileVersion}`,
	`POST ${API_PATHS.assistantMessages}`,
	`DELETE ${API_PATHS.assistantConversation}`,
	`POST ${API_PATHS.nodeSummary}`,
	`POST ${API_PATHS.rules}`,
	`PATCH ${API_PATHS.rule}`,
	`DELETE ${API_PATHS.rule}`,
	`POST ${API_PATHS.ruleMove}`,
	`POST ${API_PATHS.ruleApply}`,
]);

/**
 * Inside the session scope, after `requireSession`: the demonstration account reads anything, and
 * gets `demo_restricted` for every change outside the list above, whatever the route's own checks
 * would say.
 */
export function refuseClosedToDemo(scope: FastifyInstance): void {
	scope.addHook('preValidation', checkDemo);

	async function checkDemo(request: FastifyRequest): Promise<void> {
		const isDemo = request.currentUser !== null && isDemoAccount(request.currentUser);
		const isUnrestricted = !isDemo || SAFE_METHODS.has(request.method);

		if (isUnrestricted) {
			return;
		}

		if (!OPEN_TO_DEMO.has(`${request.method} ${request.routeOptions.url ?? ''}`)) {
			throw new DemoRestrictedError('Closed to the demonstration account');
		}
	}
}
