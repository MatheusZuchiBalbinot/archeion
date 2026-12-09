import {
	API_PATHS,
	copyJobSchema,
	fillPath,
	nodeCopySchema,
	type CopyJob,
	type CopyJobId,
	type NodeCopy,
	type NodeId,
} from '@archeion/shared';

import { getJson, requestJson, type ApiResult } from '@/api/client';

// A file's copy comes back ready; a folder's comes with the job that copies its files.
export function copyNode(nodeId: NodeId): Promise<ApiResult<NodeCopy>> {
	const path = fillPath(API_PATHS.nodeCopy, { nodeId });

	return requestJson({ method: 'POST', path, schema: nodeCopySchema });
}

export function getCopyJob(jobId: CopyJobId): Promise<ApiResult<CopyJob>> {
	return getJson(fillPath(API_PATHS.copyJob, { jobId }), copyJobSchema);
}
