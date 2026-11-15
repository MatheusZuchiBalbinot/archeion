import { NotFoundError } from '../../domain/errors';
import { DOWNLOAD_URL_TTL_SECONDS, type DownloadObject, type DownloadUrlSigner, type SignedDownload } from '../files/downloadUrlSigner';
import type { FileVersionRepository, VersionTarget } from './fileVersionRepository';

export type GetVersionDownloadUrlDependencies = {
	readonly versions: FileVersionRepository;
	readonly signer: DownloadUrlSigner;
};

export type GetVersionDownloadUrl = (target: VersionTarget) => Promise<SignedDownload>;

// The version's bytes under the file's current name, as the same short-lived link as a download.
export function buildGetVersionDownloadUrl(dependencies: GetVersionDownloadUrlDependencies): GetVersionDownloadUrl {
	const { versions, signer } = dependencies;

	return async function getVersionDownloadUrl(target: VersionTarget): Promise<SignedDownload> {
		const found = await versions.find(target);

		if (found === null) {
			throw new NotFoundError('Version not found');
		}

		const { file, version } = found;
		const versionObject: DownloadObject = { storageKey: version.storageKey, name: file.name, contentType: version.contentType };

		return signer.sign(versionObject, DOWNLOAD_URL_TTL_SECONDS);
	};
}
