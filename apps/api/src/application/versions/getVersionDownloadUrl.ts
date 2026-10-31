import { NotFoundError } from '../../domain/errors';
import type { DownloadUrlSigner, SignedDownload } from '../files/downloadUrlSigner';
import { DOWNLOAD_URL_TTL_SECONDS } from '../files/getDownloadUrl';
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
		const versionAsFile = { ...file, storageKey: version.storageKey, sizeBytes: version.sizeBytes, contentType: version.contentType };

		return signer.sign(versionAsFile, DOWNLOAD_URL_TTL_SECONDS);
	};
}
