import { buildCompleteUpload } from '../application/files/completeUpload';
import { buildGetDownloadUrl } from '../application/files/getDownloadUrl';
import { buildStartUpload } from '../application/files/startUpload';
import { buildManageRules } from '../application/rules/manageRules';
import { buildOrganizeUpload } from '../application/rules/organizeUpload';
import { buildCompleteLinkUpload } from '../application/uploadLinks/completeLinkUpload';
import { buildCreateUploadLink } from '../application/uploadLinks/createUploadLink';
import { buildListUploadLinks, buildRevokeUploadLink } from '../application/uploadLinks/manageUploadLinks';
import { buildResolveUploadLink } from '../application/uploadLinks/resolveUploadLink';
import { buildStartLinkUpload } from '../application/uploadLinks/startLinkUpload';
import { buildUnlockUploadLink } from '../application/uploadLinks/unlockUploadLink';
import { buildDeleteFileVersion } from '../application/versions/deleteFileVersion';
import { buildGetVersionDownloadUrl } from '../application/versions/getVersionDownloadUrl';
import { buildListFileVersions } from '../application/versions/listFileVersions';
import { buildRestoreFileVersion } from '../application/versions/restoreFileVersion';
import type { AppServices } from '../interfaces/http/appServices';
import type { Adapters, Repositories } from './repositories';

// A file's bytes in and out, the rules that place a new file, and its earlier versions.
export type FileServices = Pick<
	AppServices,
	| 'startUpload'
	| 'completeUpload'
	| 'getDownloadUrl'
	| 'manageRules'
	| 'listFileVersions'
	| 'getVersionDownloadUrl'
	| 'restoreFileVersion'
	| 'deleteFileVersion'
>;

// Sending files without an account: through the owner's own upload, under the link's terms.
export type UploadLinkServices = Pick<
	AppServices,
	'createUploadLink' | 'listUploadLinks' | 'revokeUploadLink' | 'resolveUploadLink' | 'unlockUploadLink' | 'startLinkUpload' | 'completeLinkUpload'
>;

export function buildFileServices(
	repositories: Repositories,
	adapters: Pick<Adapters, 'storage' | 'signer' | 'productEvents' | 'failureLog'>,
): FileServices {
	const { nodes, events, rules, uploads, versions, deletionQueue } = repositories;
	const { storage, signer, productEvents, failureLog } = adapters;
	const organize = buildOrganizeUpload({ rules, nodes, events });

	return {
		startUpload: buildStartUpload({ uploads, storage }),
		completeUpload: buildCompleteUpload({ uploads, storage, events, organize, productEvents, failureLog }),
		getDownloadUrl: buildGetDownloadUrl({ nodes, signer }),
		manageRules: buildManageRules(rules),
		listFileVersions: buildListFileVersions(versions),
		getVersionDownloadUrl: buildGetVersionDownloadUrl({ versions, signer }),
		restoreFileVersion: buildRestoreFileVersion({ versions, events }),
		deleteFileVersion: buildDeleteFileVersion({ versions, deletionQueue, storage, failureLog }),
	};
}

export function buildUploadLinkServices(
	repositories: Repositories,
	adapters: Pick<Adapters, 'passwords'>,
	files: Pick<FileServices, 'startUpload' | 'completeUpload'>,
): UploadLinkServices {
	const { nodes, uploadLinks, uploads, transact } = repositories;
	const { passwords } = adapters;

	return {
		createUploadLink: buildCreateUploadLink({ transact, passwords }),
		listUploadLinks: buildListUploadLinks({ nodes, uploadLinks }),
		revokeUploadLink: buildRevokeUploadLink({ transact }),
		resolveUploadLink: buildResolveUploadLink(uploadLinks),
		unlockUploadLink: buildUnlockUploadLink({ uploadLinks, passwords }),
		startLinkUpload: buildStartLinkUpload({ uploadLinks, passwords, uploads, startUpload: files.startUpload }),
		completeLinkUpload: buildCompleteLinkUpload({ uploadLinks, uploads, completeUpload: files.completeUpload }),
	};
}
