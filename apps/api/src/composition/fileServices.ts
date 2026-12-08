import { buildCopyFile } from '../application/copies/copyFile';
import { buildCopyFolder } from '../application/copies/copyFolder';
import { buildCopyNode } from '../application/copies/copyNode';
import { COPY_SETTINGS } from '../application/copies/copyPolicy';
import { buildGetCopyJob } from '../application/copies/getCopyJob';
import { buildCompleteUpload } from '../application/files/completeUpload';
import { buildDiscardUpload } from '../application/files/discardUpload';
import { buildGetDownloadUrl } from '../application/files/getDownloadUrl';
import { buildGetImageUrl } from '../application/files/getImageUrl';
import { buildStartFileUpload } from '../application/files/startFileUpload';
import { buildStartUpload } from '../application/files/startUpload';
import { buildApplyRule } from '../application/rules/applyRule';
import { buildManageRules } from '../application/rules/manageRules';
import { buildOrganizeUpload } from '../application/rules/organizeUpload';
import { buildGetTrashedFileUrl } from '../application/trash/getTrashedFileUrl';
import { buildCompleteLinkUpload } from '../application/uploadLinks/completeLinkUpload';
import { buildCreateUploadLink } from '../application/uploadLinks/createUploadLink';
import { buildDiscardLinkUpload } from '../application/uploadLinks/discardLinkUpload';
import { buildListUploadLinks, buildRevokeUploadLink } from '../application/uploadLinks/manageUploadLinks';
import { buildResolveUploadLink } from '../application/uploadLinks/resolveUploadLink';
import { buildStartLinkUpload } from '../application/uploadLinks/startLinkUpload';
import { buildUnlockUploadLink } from '../application/uploadLinks/unlockUploadLink';
import { buildDeleteFileVersion } from '../application/versions/deleteFileVersion';
import { buildGetVersionDownloadUrl } from '../application/versions/getVersionDownloadUrl';
import { buildListFileVersions } from '../application/versions/listFileVersions';
import { buildReadVersionTexts } from '../application/versions/readVersionTexts';
import { buildRestoreFileVersion } from '../application/versions/restoreFileVersion';
import type { CopyIdentities } from '../domain/copies/folderCopyPlan';
import { newNodeId } from '../domain/nodes/newNodeId';
import { newStorageKey } from '../domain/nodes/storageKey';
import type { AppServices } from '../interfaces/http/appServices';
import type { Adapters, Repositories } from './repositories';

// A file's bytes in and out, the rules that place a new file, and its earlier versions.
export type FileServices = Pick<
	AppServices,
	| 'startUpload'
	| 'completeUpload'
	| 'discardUpload'
	| 'getDownloadUrl'
	| 'getImageUrl'
	| 'getTrashedFileUrl'
	| 'manageRules'
	| 'applyRule'
	| 'listFileVersions'
	| 'getVersionDownloadUrl'
	| 'readVersionTexts'
	| 'restoreFileVersion'
	| 'deleteFileVersion'
	| 'startFileUpload'
	| 'copyNode'
	| 'getCopyJob'
>;

// Sending files without an account: through the owner's own upload, under the link's terms.
export type UploadLinkServices = Pick<
	AppServices,
	| 'createUploadLink'
	| 'listUploadLinks'
	| 'revokeUploadLink'
	| 'resolveUploadLink'
	| 'unlockUploadLink'
	| 'startLinkUpload'
	| 'completeLinkUpload'
	| 'discardLinkUpload'
>;

export function buildFileServices(
	repositories: Repositories,
	adapters: Pick<Adapters, 'storage' | 'signer' | 'failureLog' | 'fileTypes'>,
): FileServices {
	const { nodes, rules, uploads, fileUploads, versions, deletionQueue, copyJobs, transact } = repositories;
	const { storage, signer, failureLog, fileTypes } = adapters;
	const organize = buildOrganizeUpload({ rules, nodes, transact });
	const copyIdentities: CopyIdentities = { newNodeId, newStorageKey };
	const copyFile = buildCopyFile({ transact, storage, identities: copyIdentities, settings: COPY_SETTINGS });
	const copyFolder = buildCopyFolder({ transact, identities: copyIdentities, settings: COPY_SETTINGS });

	return {
		startUpload: buildStartUpload({ transact, storage, fileTypes }),
		completeUpload: buildCompleteUpload({ uploads, storage, organize, transact, failureLog, fileTypes }),
		discardUpload: buildDiscardUpload({ uploads, transact, storage, failureLog }),
		getDownloadUrl: buildGetDownloadUrl({ nodes, signer }),
		getImageUrl: buildGetImageUrl({ nodes, signer }),
		getTrashedFileUrl: buildGetTrashedFileUrl({ nodes, signer }),
		manageRules: buildManageRules(rules),
		applyRule: buildApplyRule({ rules, transact }),
		listFileVersions: buildListFileVersions(versions),
		getVersionDownloadUrl: buildGetVersionDownloadUrl({ versions, signer }),
		readVersionTexts: buildReadVersionTexts(versions),
		restoreFileVersion: buildRestoreFileVersion({ transact }),
		deleteFileVersion: buildDeleteFileVersion({ versions, deletionQueue, storage, failureLog }),
		startFileUpload: buildStartFileUpload({ uploads, fileUploads, storage }),
		copyNode: buildCopyNode({ nodes, copyFile, copyFolder }),
		getCopyJob: buildGetCopyJob(copyJobs),
	};
}

export function buildUploadLinkServices(
	repositories: Repositories,
	adapters: Pick<Adapters, 'passwords' | 'storage' | 'failureLog'>,
	files: Pick<FileServices, 'startUpload' | 'completeUpload'>,
): UploadLinkServices {
	const { nodes, uploadLinks, uploads, transact } = repositories;
	const { passwords, storage, failureLog } = adapters;

	return {
		createUploadLink: buildCreateUploadLink({ transact, passwords }),
		listUploadLinks: buildListUploadLinks({ nodes, uploadLinks }),
		revokeUploadLink: buildRevokeUploadLink({ transact }),
		resolveUploadLink: buildResolveUploadLink(uploadLinks),
		unlockUploadLink: buildUnlockUploadLink({ uploadLinks, passwords }),
		startLinkUpload: buildStartLinkUpload({ uploadLinks, passwords, uploads, startUpload: files.startUpload }),
		completeLinkUpload: buildCompleteLinkUpload({ uploadLinks, uploads, completeUpload: files.completeUpload }),
		discardLinkUpload: buildDiscardLinkUpload({ uploadLinks, uploads, transact, storage, failureLog }),
	};
}
