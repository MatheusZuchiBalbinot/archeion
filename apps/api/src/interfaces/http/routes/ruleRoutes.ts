import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import type { z } from 'zod';

import {
	API_PATHS,
	createRuleRequestSchema,
	HTTP_STATUS,
	ruleAppliedSchema,
	ruleListSchema,
	ruleMatchesQuerySchema,
	ruleMatchesSchema,
	ruleMoveRequestSchema,
	ruleParamsSchema,
	ruleSchema,
	updateRuleRequestSchema,
	type RuleApplied,
	type RuleDto,
	type RuleMatches,
} from '@archeion/shared';

import type { ApplyRule } from '../../../application/rules/applyRule';
import type { ManageRules } from '../../../application/rules/manageRules';
import type { RuleChanges, RuleView } from '../../../application/rules/ruleRepository';
import { toNodeDto } from '../nodeDto';
import { getCurrentUser } from '../session';

export type RuleRoutesOptions = {
	readonly manageRules: ManageRules;
	readonly applyRule: ApplyRule;
};

type CreateRoute = { Body: z.output<typeof createRuleRequestSchema> };
type RuleRoute = { Params: z.output<typeof ruleParamsSchema> };
type UpdateRoute = RuleRoute & { Body: z.output<typeof updateRuleRequestSchema> };
type MoveRoute = RuleRoute & { Body: z.output<typeof ruleMoveRequestSchema> };
type MatchesRoute = { Querystring: z.output<typeof ruleMatchesQuerySchema> };

/**
 * The owner's rules for new files in My files: list, create, edit (or turn off or on), order, delete,
 * count what one would move now and apply it to what is already there. Registered
 * inside a session scope.
 */
export async function ruleRoutes(app: FastifyInstance, options: RuleRoutesOptions): Promise<void> {
	const updateSchema = { params: ruleParamsSchema, body: updateRuleRequestSchema, response: { 200: ruleSchema } };

	app.get(API_PATHS.rules, { schema: { response: { 200: ruleListSchema } } }, handleList);
	app.post<CreateRoute>(
		API_PATHS.rules,
		{ schema: { body: createRuleRequestSchema, response: { [HTTP_STATUS.created]: ruleSchema } } },
		handleCreate,
	);
	app.patch<UpdateRoute>(API_PATHS.rule, { schema: updateSchema }, handleUpdate);
	app.get<MatchesRoute>(
		API_PATHS.ruleMatches,
		{ schema: { querystring: ruleMatchesQuerySchema, response: { 200: ruleMatchesSchema } } },
		handleMatches,
	);
	app.post<MoveRoute>(
		API_PATHS.ruleMove,
		{ schema: { params: ruleParamsSchema, body: ruleMoveRequestSchema, response: { 200: ruleSchema } } },
		handleMove,
	);
	app.post<RuleRoute>(API_PATHS.ruleApply, { schema: { params: ruleParamsSchema, response: { 200: ruleAppliedSchema } } }, handleApply);
	app.delete<RuleRoute>(API_PATHS.rule, { schema: { params: ruleParamsSchema } }, handleDelete);

	async function handleList(request: FastifyRequest): Promise<{ items: RuleDto[] }> {
		const rules = await options.manageRules.list(getCurrentUser(request).id);

		return { items: rules.map(toRuleDto) };
	}

	async function handleCreate(request: FastifyRequest<CreateRoute>, reply: FastifyReply): Promise<RuleDto> {
		const { id: ownerId } = getCurrentUser(request);
		const { nameContains, fileType, destinationId } = request.body;
		const rule = await options.manageRules.create({ ownerId, nameContains, fileType, destinationId });

		reply.code(HTTP_STATUS.created);

		return toRuleDto(rule);
	}

	async function handleUpdate(request: FastifyRequest<UpdateRoute>): Promise<RuleDto> {
		const { id: ownerId } = getCurrentUser(request);

		const { isEnabled, nameContains, fileType, destinationId } = request.body;
		const changes = withoutUndefined({ isEnabled, nameContains, fileType, destinationId });

		return toRuleDto(await options.manageRules.update({ ownerId, ruleId: request.params.ruleId, changes }));
	}

	async function handleMove(request: FastifyRequest<MoveRoute>): Promise<RuleDto> {
		const { id: ownerId } = getCurrentUser(request);

		return toRuleDto(await options.manageRules.move({ ownerId, ruleId: request.params.ruleId, direction: request.body.direction }));
	}

	async function handleMatches(request: FastifyRequest<MatchesRoute>): Promise<RuleMatches> {
		const { id: ownerId } = getCurrentUser(request);
		const { nameContains, fileType } = request.query;

		return { count: await options.manageRules.countMatches({ ownerId, nameContains, fileType: fileType ?? null }) };
	}

	async function handleApply(request: FastifyRequest<RuleRoute>): Promise<RuleApplied> {
		const { id: ownerId } = getCurrentUser(request);
		const applied = await options.applyRule({ ownerId, ruleId: request.params.ruleId });

		return { items: applied.moved.map(toNodeDto), skipped: applied.skipped };
	}

	async function handleDelete(request: FastifyRequest<RuleRoute>, reply: FastifyReply): Promise<FastifyReply> {
		const { id: ownerId } = getCurrentUser(request);

		await options.manageRules.remove({ ownerId, ruleId: request.params.ruleId });

		return reply.code(HTTP_STATUS.noContent).send();
	}
}

function toRuleDto(rule: RuleView): RuleDto {
	return {
		id: rule.id,
		nameContains: rule.nameContains,
		fileType: rule.fileType,
		destination: rule.destination,
		isEnabled: rule.isEnabled,
		appliedCount: rule.appliedCount,
		createdAt: rule.createdAt.toISOString(),
	};
}

// The body's fields that were sent: one left out stays as it was, and `null` (no kind) is a change.
function withoutUndefined(changes: RuleChanges): RuleChanges {
	return Object.fromEntries(Object.entries(changes).filter(([, value]) => value !== undefined));
}
