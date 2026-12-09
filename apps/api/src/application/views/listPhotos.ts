import { NODE_KIND, type UserId } from '@archeion/shared';

import { DOWNLOAD_URL_TTL_SECONDS, type DownloadUrlSigner, type SignedDownload } from '../files/downloadUrlSigner';
import { readPage, type LocatedPage } from '../shared/locatedPage';
import type { DriveViews, PhotoEntry } from './driveViews';
import { decodeTimeCursor, encodeTimeCursor } from './timeCursor';

export type ListPhotosDependencies = {
	readonly views: DriveViews;
	readonly signer: DownloadUrlSigner;
};

export type ListPhotosInput = {
	readonly ownerId: UserId;
	readonly cursor: string | null;
	readonly limit: number;
};

export type SignedPhoto = PhotoEntry & {
	readonly image: SignedDownload | null;
};

export type ListPhotos = (input: ListPhotosInput) => Promise<LocatedPage<SignedPhoto>>;

/**
 * Each link signed here: a grid scrolled through would otherwise ask the API once per thumbnail, and run into the limit
 * of image links.
 */
export function buildListPhotos({ views, signer }: ListPhotosDependencies): ListPhotos {
	return async function listPhotos(input: ListPhotosInput): Promise<LocatedPage<SignedPhoto>> {
		const page = await readPage({
			cursor: input.cursor,
			limit: input.limit,
			decode: decodeTimeCursor,
			fetch: (after, limit) => views.listPhotos({ ownerId: input.ownerId, after, limit }),
			cursorOf: (last) => encodeTimeCursor(last.sortKey),
		});
		const items = await Promise.all(page.items.map(withImage));

		return { ...page, items };
	};

	async function withImage(photo: PhotoEntry): Promise<SignedPhoto> {
		if (photo.node.kind !== NODE_KIND.file) {
			return { ...photo, image: null };
		}

		return { ...photo, image: await signer.sign(photo.node, DOWNLOAD_URL_TTL_SECONDS) };
	}
}
