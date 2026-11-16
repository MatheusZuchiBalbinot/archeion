import type { FastifyInstance, FastifyRequest } from 'fastify';
import type { z } from 'zod';

import {
	API_PATHS,
	folderBrowseRequestSchema,
	folderBrowseSchema,
	folderLinkDownloadRequestSchema,
	folderLinkDownloadSchema,
	NODE_KIND,
	publicFolderSchema,
	shareTokenParamsSchema,
	type FolderBrowse,
	type FolderLinkDownload,
	type PublicFolder,
	type PublicFolderEntry,
} from '@archeion/shared';

import type { BrowseFolderLink } from '../../../application/folderLinks/browseFolderLink';
import type { DescribeFolderLink } from '../../../application/folderLinks/describeFolderLink';
import type { DownloadFromFolderLink } from '../../../application/folderLinks/downloadFromFolderLink';
import type { DriveNode } from '../../../domain/nodes/node';
import { RATE_LIMITS, type LinkPasswordGuard } from '../rateLimits';
import { publicLinkView } from './publicLinkView';

export type PublicFolderLinkServices = {
	readonly describeFolderLink: DescribeFolderLink;
	readonly browseFolderLink: BrowseFolderLink;
	readonly downloadFromFolderLink: DownloadFromFolderLink;
};

export type PublicFolderLinkRoutesOptions = PublicFolderLinkServices & {
	readonly guardLinkPassword: LinkPasswordGuard;
};

type TokenRoute = { Params: z.output<typeof shareTokenParamsSchema> };
type BrowseRoute = TokenRoute & { Body: z.output<typeof folderBrowseRequestSchema> };
type DownloadRoute = TokenRoute & { Body: z.output<typeof folderLinkDownloadRequestSchema> };

/**
 * A shared folder for anyone holding its link, without a session: `GET` says its name, or only that
 * it asks for a password; `POST .../browse` lists one of its folders and `POST .../download` hands
 * out one of its files, the password in the body, never in the address. Any failure but a wrong
 * password is the same 404, the limiters count per IP, and the logs carry the route template, never
 * the token.
 */
export async function publicFolderLinkRoutes(app: FastifyInstance, options: PublicFolderLinkRoutesOptions): Promise<void> {
	const describeSchema = { params: shareTokenParamsSchema, response: { 200: publicFolderSchema } };
	const browseSchema = { params: shareTokenParamsSchema, body: folderBrowseRequestSchema, response: { 200: folderBrowseSchema } };
	const downloadSchema = { params: shareTokenParamsSchema, body: folderLinkDownloadRequestSchema, response: { 200: folderLinkDownloadSchema } };

	app.get<TokenRoute>(API_PATHS.publicFolderLink, { schema: describeSchema, config: { rateLimit: RATE_LIMITS.publicShare } }, handleDescribe);
	app.post<BrowseRoute>(
		API_PATHS.publicFolderLinkBrowse,
		{ schema: browseSchema, config: { rateLimit: RATE_LIMITS.folderLinkBrowse } },
		handleBrowse,
	);
	app.post<DownloadRoute>(
		API_PATHS.publicFolderLinkDownload,
		{ schema: downloadSchema, config: { rateLimit: RATE_LIMITS.folderLinkDownload } },
		handleDownload,
	);

	async function handleDescribe(request: FastifyRequest<TokenRoute>): Promise<PublicFolder> {
		const folder = await options.describeFolderLink(request.params.token);

		return publicLinkView(folder.requiresPassword, () => ({ name: folder.name }));
	}

	async function handleBrowse(request: FastifyRequest<BrowseRoute>): Promise<FolderBrowse> {
		const { password, folderId, cursor } = request.body;
		const browseInput = { token: request.params.token, password, folderId, cursor };
		const browsed = await options.guardLinkPassword(request, request.params.token, () => options.browseFolderLink(browseInput));

		return {
			path: browsed.path.map((folder) => ({ id: folder.id, name: folder.name })),
			items: browsed.items.map(toPublicEntry),
			nextCursor: browsed.nextCursor,
		};
	}

	async function handleDownload(request: FastifyRequest<DownloadRoute>): Promise<FolderLinkDownload> {
		const downloadInput = { token: request.params.token, password: request.body.password, fileId: request.body.fileId };
		const download = await options.guardLinkPassword(request, request.params.token, () => options.downloadFromFolderLink(downloadInput));

		return { download: { url: download.url, expiresAt: download.expiresAt.toISOString() } };
	}
}

function toPublicEntry(node: DriveNode): PublicFolderEntry {
	if (node.kind === NODE_KIND.folder) {
		return { kind: NODE_KIND.folder, id: node.id, name: node.name };
	}

	return {
		kind: NODE_KIND.file,
		id: node.id,
		name: node.name,
		sizeBytes: node.sizeBytes,
		contentType: node.contentType,
		updatedAt: node.updatedAt.toISOString(),
	};
}
