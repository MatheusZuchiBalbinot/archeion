import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import type { z } from 'zod';

import {
	API_PATHS,
	createRuleRequestSchema,
	ruleListSchema,
	ruleParamsSchema,
	ruleSchema,
	updateRuleRequestSchema,
	type RuleDto,
} from '@archeion/shared';

import type { ManageRules } from '../../../application/rules/manageRules';
import type { RuleView } from '../../../application/rules/ruleRepository';
import { getCurrentUser } from '../session';

export type RuleRoutesOptions = {
	readonly manageRules: ManageRules;
};

type CreateRoute = { Body: z.output<typeof createRuleRequestSchema> };
type RuleRoute = { Params: z.output<typeof ruleParamsSchema> };
type UpdateRoute = RuleRoute & { Body: z.output<typeof updateRuleRequestSchema> };

const HTTP_CREATED = 201;
const HTTP_NO_CONTENT = 204;

/**
 * The owner's rules for new files in My files: list, create, turn off or on, delete. Registered
 * inside a session scope.
 */
export async function ruleRoutes(app: FastifyInstance, options: RuleRoutesOptions): Promise<void> {
	const updateSchema = { params: ruleParamsSchema, body: updateRuleRequestSchema, response: { 200: ruleSchema } };

	app.get(API_PATHS.rules, { schema: { response: { 200: ruleListSchema } } }, handleList);
	app.post<CreateRoute>(API_PATHS.rules, { schema: { body: createRuleRequestSchema, response: { [HTTP_CREATED]: ruleSchema } } }, handleCreate);
	app.patch<UpdateRoute>(API_PATHS.rule, { schema: updateSchema }, handleUpdate);
	app.delete<RuleRoute>(API_PATHS.rule, { schema: { params: ruleParamsSchema } }, handleDelete);

	async function handleList(request: FastifyRequest): Promise<{ items: RuleDto[] }> {
		const rules = await options.manageRules.list(getCurrentUser(request).id);

		return { items: rules.map(toRuleDto) };
	}

	async function handleCreate(request: FastifyRequest<CreateRoute>, reply: FastifyReply): Promise<RuleDto> {
		const { id: ownerId } = getCurrentUser(request);
		const { nameContains, fileType, destinationId } = request.body;
		const rule = await options.manageRules.create({ ownerId, nameContains, fileType, destinationId });

		reply.code(HTTP_CREATED);

		return toRuleDto(rule);
	}

	async function handleUpdate(request: FastifyRequest<UpdateRoute>): Promise<RuleDto> {
		const { id: ownerId } = getCurrentUser(request);

		return toRuleDto(await options.manageRules.setEnabled({ ownerId, ruleId: request.params.ruleId, isEnabled: request.body.isEnabled }));
	}

	async function handleDelete(request: FastifyRequest<RuleRoute>, reply: FastifyReply): Promise<FastifyReply> {
		const { id: ownerId } = getCurrentUser(request);

		await options.manageRules.remove({ ownerId, ruleId: request.params.ruleId });

		return reply.code(HTTP_NO_CONTENT).send();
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
