import { z } from 'zod';

import { namedCategorySchema } from './fileCategories';
import { nodeSchema } from './folders';
import { nodeIdSchema } from './ids';
import { literalsOf } from './literals';
import { nodeLocationSchema } from './views';

export type RuleId = z.infer<typeof ruleIdSchema>;

export type RuleFileType = z.infer<typeof ruleFileTypeSchema>;

export type RuleDto = z.infer<typeof ruleSchema>;

export type CreateRuleRequest = z.input<typeof createRuleRequestSchema>;

export type RuleList = z.infer<typeof ruleListSchema>;

export type UpdateRuleRequest = z.input<typeof updateRuleRequestSchema>;

export type RuleMove = z.infer<typeof ruleMoveRequestSchema>['direction'];

export type RuleMatches = z.infer<typeof ruleMatchesSchema>;

export type RuleApplied = z.infer<typeof ruleAppliedSchema>;

// Plenty for the ways one person sorts their files; a long list would be hard to follow.
export const MAX_RULES = 50;
export const MAX_RULE_TEXT_LENGTH = 100;

export const ruleIdSchema = z.uuid().brand<'RuleId'>();

export const ruleFileTypeSchema = namedCategorySchema;

// "Files sent to My files whose name has these words (and of this kind) go to that folder."
export const createRuleRequestSchema = z.object({
	nameContains: z.string().trim().min(1).max(MAX_RULE_TEXT_LENGTH),
	fileType: ruleFileTypeSchema.nullable().default(null),
	destinationId: nodeIdSchema,
});

// Its count stays.
export const updateRuleRequestSchema = z
	.object({
		isEnabled: z.boolean().optional(),
		nameContains: z.string().trim().min(1).max(MAX_RULE_TEXT_LENGTH).optional(),
		fileType: ruleFileTypeSchema.nullable().optional(),
		destinationId: nodeIdSchema.optional(),
	})
	.refine((request) => Object.values(request).some((value) => value !== undefined), { message: 'Nothing to change' });

export const ruleMoveRequestSchema = z.object({ direction: z.enum(['up', 'down']) });

export const RULE_MOVE = literalsOf(ruleMoveRequestSchema.shape.direction.options);

// A rule made or still being typed: the files in My files it matches now.
export const ruleMatchesQuerySchema = z.object({
	nameContains: z.string().trim().min(1).max(MAX_RULE_TEXT_LENGTH),
	fileType: ruleFileTypeSchema.optional(),
});

export const ruleMatchesSchema = z.object({ count: z.number().int().nonnegative() });

// What moved (for "Undo") and how many could not (a name taken in the folder).
export const ruleAppliedSchema = z.object({ items: z.array(nodeSchema), skipped: z.number().int().nonnegative() });

export const ruleSchema = z.object({
	id: ruleIdSchema,
	nameContains: z.string(),
	fileType: ruleFileTypeSchema.nullable(),
	destination: nodeLocationSchema,
	isEnabled: z.boolean(),
	appliedCount: z.number().int().nonnegative(),
	createdAt: z.iso.datetime(),
});

// In the order they apply: the first one that matches a file moves it.
export const ruleListSchema = z.object({ items: z.array(ruleSchema) });

export const ruleParamsSchema = z.object({ ruleId: ruleIdSchema });
