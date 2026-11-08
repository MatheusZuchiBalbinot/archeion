import { NODE_KIND, type UserId } from '@archeion/shared';

import { DOWNLOAD_URL_TTL_SECONDS, type DownloadUrlSigner, type SignedDownload } from '../files/downloadUrlSigner';
import type { TimeSortKey } from '../shared/located';
import { readPage, type LocatedPage, type PageRequest } from '../shared/locatedPage';
import type { DriveViews, PhotoEntry } from './driveViews';
import { decodeTimeCursor, encodeTimeCursor } from './timeCursor';

export type ListPhotosDependencies = {
	readonly views: DriveViews;
	readonly signer: DownloadUrlSigner;
};

export type ListPhotosInput = {
	readonly ownerId: UserId;
	readonly cursor: string | undefined;
	readonly limit: number;
};

// A photo with the link its thumbnail is drawn from.
export type SignedPhoto = PhotoEntry & {
	readonly image: SignedDownload | null;
};

export type ListPhotos = (input: ListPhotosInput) => Promise<LocatedPage<SignedPhoto>>;

/**
 * The owner's images, a page at a time, each with its link already signed: a grid scrolled through
 * would otherwise ask the API once per thumbnail, and run into the limit of image links.
 */
export function buildListPhotos({ views, signer }: ListPhotosDependencies): ListPhotos {
	return async function listPhotos(input: ListPhotosInput): Promise<LocatedPage<SignedPhoto>> {
		const request: PageRequest<PhotoEntry, TimeSortKey> = {
			cursor: input.cursor,
			limit: input.limit,
			decode: decodeTimeCursor,
			fetch: (after, limit) => views.listPhotos({ ownerId: input.ownerId, after, limit }),
			cursorOf: (last) => encodeTimeCursor(last.sortKey),
		};
		const page = await readPage(request);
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
