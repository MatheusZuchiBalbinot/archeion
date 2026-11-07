import { MAX_ALBUM_FILES, MS_PER_SECOND, type NodeId } from '@archeion/shared';

import { ALBUM_ACCESS } from '../../constants/archeion';
import { ALBUM_VISIT_QUIET_MS } from '../../domain/albums/albumRules';
import { NotFoundError } from '../../domain/errors';
import type { StoredFile } from '../../domain/nodes/node';
import { DOWNLOAD_URL_TTL_SECONDS, type DownloadUrlSigner } from '../files/downloadUrlSigner';
import type { PasswordHasher } from '../links/passwordHasher';
import { checkLinkPassword } from '../links/publicLink';
import { hashToken } from '../secureTokens';
import type { Clock } from '../shared/clock';
import type { AlbumCatalog } from './albumCatalog';
import type { AlbumLinkRepository } from './albumLinkRepository';

export type OpenAlbumDependencies = {
	readonly albumLinks: AlbumLinkRepository;
	readonly catalog: AlbumCatalog;
	readonly passwords: PasswordHasher;
	readonly signer: DownloadUrlSigner;
	readonly clock: Clock;
};

export type SignedAlbumFile = {
	readonly file: StoredFile;
	readonly url: string;
};

export type OpenedAlbum = {
	readonly name: string;
	readonly description: string | null;
	readonly coverId: NodeId | null;
	readonly files: ReadonlyArray<SignedAlbumFile>;
	// When the first of the links runs out: the page asks for fresh ones before then.
	readonly expiresAt: Date;
};

export type AlbumAccessInput = {
	readonly token: string;
	readonly password: string | null;
};

export type OpenAlbum = (input: AlbumAccessInput) => Promise<OpenedAlbum>;

/**
 * An album as whoever holds its link sees it: the password checked, the visit counted, a short
 * link signed for each file. A wrong password says so; anything else is the same 404.
 */
export function buildOpenAlbum({ albumLinks, catalog, passwords, signer, clock }: OpenAlbumDependencies): OpenAlbum {
	return async function openAlbum(input: AlbumAccessInput): Promise<OpenedAlbum> {
		const album = await albumLinks.findShared(hashToken(input.token));

		if (album === null) {
			throw new NotFoundError('Album not found');
		}

		await checkLinkPassword(passwords, album.passwordHash, input.password);

		// Counted in the statement that checks the link still works: one revoked since it was read is
		// refused here, before any file is signed.
		const access = await albumLinks.recordAccess(album.linkId, ALBUM_VISIT_QUIET_MS);

		if (access === ALBUM_ACCESS.inactive) {
			throw new NotFoundError('Album not found');
		}

		const contents = await catalog.contentsOf({ ownerId: album.ownerId, collectionId: album.collectionId, maxFiles: MAX_ALBUM_FILES });

		if (contents === null) {
			throw new NotFoundError('Album not found');
		}

		const files = await Promise.all(contents.files.map((file) => signFile(signer, file)));

		return { name: contents.name, description: contents.description, coverId: contents.coverId, files, expiresAt: earliestExpiry(files, clock()) };
	};
}

async function signFile(signer: DownloadUrlSigner, file: StoredFile): Promise<SignedAlbumFile & { readonly expiresAt: Date }> {
	const download = await signer.sign(file, DOWNLOAD_URL_TTL_SECONDS);

	return { file, url: download.url, expiresAt: download.expiresAt };
}

// An empty album still says when to ask again.
function earliestExpiry(files: ReadonlyArray<{ readonly expiresAt: Date }>, now: Date): Date {
	const fallback = new Date(now.getTime() + DOWNLOAD_URL_TTL_SECONDS * MS_PER_SECOND);

	return files.reduce((earliest, file) => (file.expiresAt < earliest ? file.expiresAt : earliest), fallback);
}
