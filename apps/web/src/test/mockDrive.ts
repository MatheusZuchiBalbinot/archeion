import { z } from 'zod';

import {
	API_PATHS,
	fillPath,
	MIME_TYPE,
	nodeSchema,
	type FileDto,
	type FolderDto,
	type NodeDto,
} from '@archeion/shared';

import {
	ANA,
	errorResponse,
	file,
	folder,
	mockApi,
	okResponse,
	ROOT_FOLDER_ID,
	type MockApi,
	type MockRequest,
	type MockResponse,
	type MockRoutes,
} from './mockApi';

export type MockDriveOptions = {
	// More folders, beyond the root, Trabalho and Casa.
	readonly folders?: ReadonlyArray<FolderDto>;
	readonly files?: ReadonlyArray<FileDto>;
	readonly extraRoutes?: MockRoutes;
};

export const WORK = folder('01900000-0000-7000-8000-000000000002', ROOT_FOLDER_ID, 'Trabalho');
export const HOME = folder('01900000-0000-7000-8000-000000000003', ROOT_FOLDER_ID, 'Casa');
export const UPLOAD_ID = '01900000-0000-7000-8000-0000000000fe';
export const STORAGE_URL = 'http://storage.test/archeion-files';

const ROOT = folder(ROOT_FOLDER_ID, null, '');

export const CREATED_FOLDER_ID = '01900000-0000-7000-8000-0000000000ff';
const TICKET_FIELDS = { key: `pending/${UPLOAD_ID}`, policy: 'signed-policy', 'Content-Type': MIME_TYPE.octetStream };
const createFolderBodySchema = z.object({ parentId: z.string(), name: z.string() });
const startUploadBodySchema = z.object({ parentId: z.string(), name: z.string(), sizeBytes: z.number() });
const updateBodySchema = z.object({ name: z.string().optional(), parentId: z.string().optional() });
const moveManyBodySchema = z.object({ nodeIds: z.array(z.string()), parentId: z.string() });

/**
 * A small in-memory drive behind the mocked API: listings, paths, create, rename, move and
 * uploads change the same nodes, so the page sees its own changes after refetching. Listings
 * come folders first, then files, by name, like the API sends them.
 */
export function mockDrive(options: MockDriveOptions = {}): MockApi {
	const nodes: ReadonlyArray<NodeDto> = [ROOT, HOME, WORK, ...(options.folders ?? []), ...(options.files ?? [])];
	const byId = new Map<string, NodeDto>(nodes.map((node) => [node.id, node]));
	let pendingUpload: { parentId: string; name: string; sizeBytes: number } | null = null;
	const routes: Record<string, (request: MockRequest) => MockResponse> = {
		[`GET ${API_PATHS.me}`]: () => okResponse(ANA),
		[`POST ${API_PATHS.folders}`]: createFolder,
		[`POST ${API_PATHS.uploads}`]: startUpload,
		[`POST ${fillPath(API_PATHS.uploadComplete, { uploadId: UPLOAD_ID })}`]: completeUpload,
		[`POST ${API_PATHS.nodesMove}`]: moveMany,
	};

	for (const id of [...byId.keys(), UPLOAD_ID, CREATED_FOLDER_ID]) {
		routes[`GET ${fillPath(API_PATHS.folderChildren, { folderId: id })}`] = () =>
			okResponse({ items: childrenOf(id), nextCursor: null, childCounts: countsOf(id) });
		routes[`GET ${fillPath(API_PATHS.folderPath, { folderId: id })}`] = () => okResponse({ items: pathOf(id) });
		routes[`PATCH ${fillPath(API_PATHS.node, { nodeId: id })}`] = (request) => update(id, request);
	}

	// Each folder listed in the parent, with how many items it holds itself.
	function countsOf(parentId: string): Record<string, number> {
		const folders = childrenOf(parentId).filter((node) => node.kind === 'folder');

		return Object.fromEntries(folders.map((folder) => [folder.id, childrenOf(folder.id).length]));
	}

	function childrenOf(parentId: string): NodeDto[] {
		return [...byId.values()].filter((node) => node.parentId === parentId).toSorted(compareForListing);
	}

	function pathOf(id: string): FolderDto[] {
		const current = byId.get(id);

		if (current === undefined || current.kind !== 'folder') {
			return [];
		}

		return current.parentId === null ? [current] : [...pathOf(current.parentId), current];
	}

	function createFolder(request: MockRequest): MockResponse {
		const { parentId, name } = createFolderBodySchema.parse(request.body);
		const created = folder(CREATED_FOLDER_ID, parentId, name);

		byId.set(created.id, created);

		return { status: 201, body: created };
	}

	function startUpload(request: MockRequest): MockResponse {
		pendingUpload = startUploadBodySchema.parse(request.body);

		const ticket = {
			uploadId: UPLOAD_ID,
			name: pendingUpload.name,
			url: STORAGE_URL,
			fields: TICKET_FIELDS,
			expiresAt: '2026-10-28T12:10:00.000Z',
		};

		return { status: 201, body: ticket };
	}

	function completeUpload(): MockResponse {
		if (pendingUpload === null) {
			return errorResponse(404, 'not_found');
		}

		const uploaded = file(UPLOAD_ID, pendingUpload.parentId, pendingUpload.name, pendingUpload.sizeBytes);

		byId.set(uploaded.id, uploaded);

		return okResponse(uploaded);
	}

	// All of them or none, as the API moves several items.
	function moveMany(request: MockRequest): MockResponse {
		const { nodeIds, parentId } = moveManyBodySchema.parse(request.body);
		const responses = nodeIds.map((id) => update(id, { ...request, body: { parentId } }));
		const failure = responses.find((response) => response.status !== 200);

		return failure ?? okResponse({ items: responses.map((response) => response.body) });
	}

	function update(id: string, request: MockRequest): MockResponse {
		const current = byId.get(id);
		const changes = updateBodySchema.parse(request.body);

		if (current === undefined || current.parentId === null) {
			return errorResponse(409, 'root_folder_immutable');
		}

		const updated = nodeSchema.parse({
			...current,
			name: changes.name ?? current.name,
			parentId: changes.parentId ?? current.parentId,
		});

		byId.set(id, updated);

		return okResponse(updated);
	}

	return mockApi({ ...routes, ...options.extraRoutes });
}

export function findRequest(api: MockApi, method: string, path: string): MockRequest | undefined {
	return api.requests.find((request) => request.method === method && request.path === path);
}

function compareForListing(first: NodeDto, second: NodeDto): number {
	if (first.kind !== second.kind) {
		return first.kind === 'folder' ? -1 : 1;
	}

	return first.name.toLowerCase().localeCompare(second.name.toLowerCase());
}
