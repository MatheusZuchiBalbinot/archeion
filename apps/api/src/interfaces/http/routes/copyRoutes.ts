import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import type { z } from 'zod';

import {
	API_PATHS,
	copyJobParamsSchema,
	copyJobSchema,
	HTTP_STATUS,
	NODE_KIND,
	nodeCopySchema,
	nodeParamsSchema,
	type CopyJob,
	type NodeCopy,
} from '@archeion/shared';

import type { CopyNode } from '../../../application/copies/copyNode';
import type { GetCopyJob } from '../../../application/copies/getCopyJob';
import { toFileDto, toFolderDto } from '../nodeDto';
import { RATE_LIMITS } from '../rateLimits';
import { getCurrentUser } from '../session';

export type CopyRoutesOptions = {
	readonly copyNode: CopyNode;
	readonly getCopyJob: GetCopyJob;
};

type CopyRoute = { Params: z.output<typeof nodeParamsSchema> };
type JobRoute = { Params: z.output<typeof copyJobParamsSchema> };

/**
 * A copy of a file or a folder beside it. A file's answers 201, ready; a folder's answers 202, its
 * files still being copied by the worker, and its job says how far it got. Registered inside a
 * session scope.
 */
export async function copyRoutes(app: FastifyInstance, options: CopyRoutesOptions): Promise<void> {
	const copySchema = { params: nodeParamsSchema, response: { [HTTP_STATUS.created]: nodeCopySchema, [HTTP_STATUS.accepted]: nodeCopySchema } };
	const jobSchema = { params: copyJobParamsSchema, response: { 200: copyJobSchema } };

	app.post<CopyRoute>(API_PATHS.nodeCopy, { schema: copySchema, config: { rateLimit: RATE_LIMITS.copy } }, handleCopy);
	app.get<JobRoute>(API_PATHS.copyJob, { schema: jobSchema }, handleJob);

	async function handleCopy(request: FastifyRequest<CopyRoute>, reply: FastifyReply): Promise<NodeCopy> {
		const copied = await options.copyNode({ ownerId: getCurrentUser(request).id, nodeId: request.params.nodeId });

		if (copied.kind === NODE_KIND.file) {
			reply.code(HTTP_STATUS.created);

			return { kind: 'file', file: toFileDto(copied.file) };
		}

		reply.code(HTTP_STATUS.accepted);

		return { kind: 'folder', folder: toFolderDto(copied.folder), job: copied.job };
	}

	async function handleJob(request: FastifyRequest<JobRoute>): Promise<CopyJob> {
		return options.getCopyJob({ ownerId: getCurrentUser(request).id, jobId: request.params.jobId });
	}
}
