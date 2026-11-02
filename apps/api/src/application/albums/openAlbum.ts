import { MAX_ALBUM_FILES } from '@archeion/shared';

import { NotFoundError, SharePasswordInvalidError } from '../../domain/errors';
import type { DriveNode, StoredFile } from '../../domain/nodes/node';
import type { CollectionReads } from '../collections/collectionReads';
import type { DownloadUrlSigner } from '../files/downloadUrlSigner';
import { DOWNLOAD_URL_TTL_SECONDS } from '../files/getDownloadUrl';
import { hashToken } from '../secureTokens';
import type { PasswordHasher } from '../shares/passwordHasher';
import type { AlbumLinkRepository } from './albumLinkRepository';

export type OpenAlbumDependencies = {
	readonly albumLinks: AlbumLinkRepository;
	readonly views: CollectionReads;
	readonly passwords: PasswordHasher;
	readonly signer: DownloadUrlSigner;
};

export type AlbumDescription = {
	readonly name: string;
	readonly requiresPassword: boolean;
};

export type SignedAlbumFile = {
	readonly file: StoredFile;
	readonly url: string;
};

export type OpenedAlbum = {
	readonly name: string;
	readonly description: string | null;
	// Among the files: a cover that went to the trash is left out with them.
	readonly coverId: string | null;
	readonly files: ReadonlyArray<SignedAlbumFile>;
	readonly expiresAt: Date;
};

export type AlbumAccessInput = {
	readonly token: string;
	readonly password: string | null;
};

const MS_PER_SECOND = 1000;

// The page asks for fresh links before the signed ones run out; within this long of a counted
// opening, asking again is the same visit and is not counted.
export const ALBUM_ACCESS_QUIET_MS = 30 * 60 * 1000;

export type OpenAlbum = {
	// What the page shows before it opens; the same 404 for any link that does not work.
	readonly describe: (token: string) => Promise<AlbumDescription>;
	// Checks the password, counts the opening (once per ALBUM_ACCESS_QUIET_MS) and signs a short
	// link to each file outside the trash.
	readonly open: (input: AlbumAccessInput) => Promise<OpenedAlbum>;
};

/**
 * An album as whoever holds its link sees it. A wrong password says so; anything else (expired,
 * revoked, made up, a deleted collection) is the same 404.
 */
export function buildOpenAlbum({ albumLinks, views, passwords, signer }: OpenAlbumDependencies): OpenAlbum {
	async function describe(token: string): Promise<AlbumDescription> {
		const album = await albumLinks.findShared(hashToken(token));

		if (album === null) {
			throw new NotFoundError('Album not found');
		}

		return { name: album.name, requiresPassword: album.passwordHash !== null };
	}

	async function open(input: AlbumAccessInput): Promise<OpenedAlbum> {
		const album = await albumLinks.findShared(hashToken(input.token));

		if (album === null) {
			throw new NotFoundError('Album not found');
		}

		if (album.passwordHash !== null) {
			const isRight = input.password !== null && (await passwords.verify(album.passwordHash, input.password));

			if (!isRight) {
				throw new SharePasswordInvalidError('The password is not right');
			}
		}

		if ((await albumLinks.recordAccess(album.linkId, ALBUM_ACCESS_QUIET_MS)) === 'inactive') {
			throw new NotFoundError('Album not found');
		}

		const query = { ownerId: album.ownerId, collectionId: album.collectionId, after: null, limit: MAX_ALBUM_FILES };
		const entries = await views.listCollectionItems(query);
		const files = entries.map((entry) => entry.node).filter(isStoredFile);
		const downloads = await Promise.all(files.map((file) => signer.sign(file, DOWNLOAD_URL_TTL_SECONDS)));
		const signedFiles = files.map((file, index) => ({ file, url: downloads[index]?.url ?? '' }));
		// Signed together, so they end together; an empty album still says when to ask again.
		const expiresAt = downloads[0]?.expiresAt ?? new Date(Date.now() + DOWNLOAD_URL_TTL_SECONDS * MS_PER_SECOND);

		const coverId = files.some((file) => file.id === album.coverNodeId) ? album.coverNodeId : null;

		return { name: album.name, description: album.description, coverId, files: signedFiles, expiresAt };
	}

	return { describe, open };
}

function isStoredFile(node: DriveNode): node is StoredFile {
	return node.kind === 'file';
}
