import type { FastifyInstance, FastifyRequest } from 'fastify';
import type { z } from 'zod';

import {
	activityQuerySchema,
	API_PATHS,
	driveActivityPageSchema,
	nodeActivitySchema,
	nodeDetailsSchema,
	nodeParamsSchema,
	type DriveActivityPage,
	type DriveEvent,
	type NodeActivity,
	type NodeDetails,
	type NodeEventDto,
} from '@archeion/shared';

import type { ActivityEntry } from '../../../application/activity/activityReads';
import type { ListDriveActivity } from '../../../application/activity/listDriveActivity';
import type { ListNodeActivity } from '../../../application/activity/listNodeActivity';
import type { NodeEvent } from '../../../application/shared/nodeEventLog';
import type { GetNodeDetails } from '../../../application/views/getNodeDetails';
import { toLocatedNodeDto } from '../nodeDto';
import { RATE_LIMITS } from '../rateLimits';
import { getCurrentUser } from '../session';

export type ActivityRoutesOptions = {
	readonly getNodeDetails: GetNodeDetails;
	readonly listNodeActivity: ListNodeActivity;
	readonly listDriveActivity: ListDriveActivity;
};

type NodeRoute = { Params: z.output<typeof nodeParamsSchema> };
type DriveActivityRoute = { Querystring: z.output<typeof activityQuerySchema> };

/**
 * What an item is and what happened to it, which the details panel reads together, and what happened
 * across the drive. Registered inside a session scope.
 */
export async function activityRoutes(app: FastifyInstance, options: ActivityRoutesOptions): Promise<void> {
	const detailsSchema = { params: nodeParamsSchema, response: { 200: nodeDetailsSchema } };
	const detailsConfig = { rateLimit: RATE_LIMITS.nodeDetails, isDriveWide: true };
	const nodeActivitySchemas = { params: nodeParamsSchema, response: { 200: nodeActivitySchema } };
	const driveActivitySchema = { querystring: activityQuerySchema, response: { 200: driveActivityPageSchema } };

	app.get<NodeRoute>(API_PATHS.nodeDetails, { schema: detailsSchema, config: detailsConfig }, handleDetails);
	app.get<NodeRoute>(API_PATHS.nodeActivity, { schema: nodeActivitySchemas }, handleNodeActivity);
	app.get<DriveActivityRoute>(API_PATHS.activity, { schema: driveActivitySchema }, handleDriveActivity);

	async function handleDetails(request: FastifyRequest<NodeRoute>): Promise<NodeDetails> {
		const { id: ownerId } = getCurrentUser(request);

		return options.getNodeDetails({ ownerId, nodeId: request.params.nodeId });
	}

	async function handleNodeActivity(request: FastifyRequest<NodeRoute>): Promise<NodeActivity> {
		const { id: ownerId } = getCurrentUser(request);
		const events = await options.listNodeActivity({ ownerId, nodeId: request.params.nodeId });

		return { items: events.map(toNodeEventDto) };
	}

	async function handleDriveActivity(request: FastifyRequest<DriveActivityRoute>): Promise<DriveActivityPage> {
		const { id: ownerId } = getCurrentUser(request);
		const { cursor, limit, kind, folderId, nodeId } = request.query;
		const page = await options.listDriveActivity({ ownerId, cursor, limit, kind, folderId, nodeId });

		return { items: page.items.map(toDriveEventDto), nextCursor: page.nextCursor };
	}
}

function toDriveEventDto(entry: ActivityEntry): DriveEvent {
	return { id: entry.sortKey.eventId, event: toNodeEventDto(entry.event), item: toLocatedNodeDto(entry) };
}

function toNodeEventDto(event: NodeEvent): NodeEventDto {
	return { kind: event.kind, at: event.at.toISOString(), name: event.name, folder: event.folder, rewoundTo: event.rewoundTo?.toISOString() ?? null };
}
