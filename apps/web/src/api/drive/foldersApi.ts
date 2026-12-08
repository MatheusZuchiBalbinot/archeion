import {
	API_PATHS,
	fillPath,
	folderPathSchema,
	folderSchema,
	movedNodesResponseSchema,
	nodePageSchema,
	nodeSchema,
	rewindJobSchema,
	rewindJobStartedSchema,
	rewindPlanSchema,
	type CreateFolderRequest,
	type FolderColor,
	type FolderDto,
	type FolderPath,
	type MoveNodesRequest,
	type NodeDto,
	type NodeId,
	type NodePage,
	type RewindJobId,
	type RewindPlan,
	type RewindResult,
	type UpdateNodeRequest,
} from '@archeion/shared';

import { apiQuery, type ApiQuery } from '@/api/apiQuery';
import { getJson, requestJson, type ApiResult, type QueryParams } from '@/api/client';
import { QUERY_KEYS } from '@/api/queryKeys';
import { STATUS } from '@/constants/archeion';
import type { ChildrenFilter } from '@/domain/folders/childrenFilter';
import type { ChildrenOrder } from '@/domain/folders/childrenOrder';
import { whenPageActive } from '@/lib/pageActivity';

import { driveEvents } from './driveEventsApi';

export type RewindRequest = {
	readonly folderId: NodeId;
	readonly at: string;
	// The plan as the person saw and confirmed it: nothing outside it changes.
	readonly itemIds: ReadonlyArray<NodeId>;
};

export function folderPathQuery(folderId: NodeId): ApiQuery<FolderPath> {
	return apiQuery(QUERY_KEYS.folderPath(folderId), () => getFolderPath(folderId));
}

// What going back to the moment would change; asked only once a moment is picked.
export function rewindPlanQuery(folderId: NodeId, at: string | null): ApiQuery<RewindPlan> {
	const plan = apiQuery(QUERY_KEYS.rewindPlan(folderId, at), () => getRewindPlan(folderId, at ?? ''));

	return { ...plan, enabled: at !== null };
}

export function listFolderChildren(
	folderId: NodeId,
	order: ChildrenOrder,
	filter: ChildrenFilter,
	cursor: string | null,
): Promise<ApiResult<NodePage>> {
	const path = fillPath(API_PATHS.folderChildren, { folderId });
	const query: QueryParams = { sort: order.field, direction: order.direction, q: filter.text, type: filter.type, cursor };

	return getJson(path, nodePageSchema, query);
}

export function getFolderPath(folderId: NodeId): Promise<ApiResult<FolderPath>> {
	const path = fillPath(API_PATHS.folderPath, { folderId });

	return getJson(path, folderPathSchema);
}

export function createFolder(request: CreateFolderRequest): Promise<ApiResult<FolderDto>> {
	return requestJson({ method: 'POST', path: API_PATHS.folders, schema: folderSchema, body: request });
}

// Several items into one folder at once: all of them, or none (the error says why).
export function moveNodes(request: MoveNodesRequest): Promise<ApiResult<{ readonly items: ReadonlyArray<NodeDto> }>> {
	return requestJson({ method: 'POST', path: API_PATHS.nodesMove, schema: movedNodesResponseSchema, body: request });
}

// Renames and/or moves a folder or a file.
export function updateNode(nodeId: NodeId, request: UpdateNodeRequest): Promise<ApiResult<NodeDto>> {
	const path = fillPath(API_PATHS.node, { nodeId });

	return requestJson({ method: 'PATCH', path, schema: nodeSchema, body: request });
}

export function setFolderColor(folderId: NodeId, color: FolderColor | null): Promise<ApiResult<FolderDto>> {
	const path = fillPath(API_PATHS.folderColor, { folderId });

	return requestJson({ method: 'PUT', path, schema: folderSchema, body: { color } });
}

// What going back to a moment would change in the folder and below it, changing nothing.
function getRewindPlan(folderId: NodeId, at: string): Promise<ApiResult<RewindPlan>> {
	return getJson(fillPath(API_PATHS.folderRewind, { folderId }), rewindPlanSchema, { at });
}

// How many times the page asks how a confirmed rewind is going, which runs in the background. It
// asks at each change the drive's stream tells of the job, or after a while without one.
const REWIND_MAX_POLLS = 600;

/**
 * Takes the folder back to the moment, through the plan confirmed. The API answers at once and runs
 * it in the background; this waits for the end and answers with what it did.
 */
export async function applyRewind(request: RewindRequest): Promise<ApiResult<RewindResult>> {
	const path = fillPath(API_PATHS.folderRewind, { folderId: request.folderId });
	const body = { at: request.at, itemIds: request.itemIds };
	const started = await requestJson({ method: 'POST', path, schema: rewindJobStartedSchema, body });

	if (!started.ok) {
		return started;
	}

	return waitForRewind(started.data.jobId);
}

async function waitForRewind(jobId: RewindJobId): Promise<ApiResult<RewindResult>> {
	const path = fillPath(API_PATHS.rewindJob, { jobId });

	for (let poll = 0; poll < REWIND_MAX_POLLS; poll += 1) {
		const job = await getJson(path, rewindJobSchema);

		if (!job.ok) {
			return job;
		}

		if (job.data.status === STATUS.done) {
			return { ok: true, data: job.data.result };
		}

		if (job.data.status === STATUS.failed) {
			return { ok: false, error: 'internal_error' };
		}

		await driveEvents.waitForJobChange(jobId);
		await whenPageActive();
	}

	return { ok: false, error: 'network_error' };
}
