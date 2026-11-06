import { z } from 'zod';

import { namedCategorySchema } from './fileCategories';
import { nodeIdSchema } from './ids';
import { nodeLocationSchema } from './views';

export type RuleId = z.infer<typeof ruleIdSchema>;

export type RuleFileType = z.infer<typeof ruleFileTypeSchema>;

export type RuleDto = z.infer<typeof ruleSchema>;

export type CreateRuleRequest = z.input<typeof createRuleRequestSchema>;

export type RuleList = z.infer<typeof ruleListSchema>;

// Plenty for the ways one person sorts their files; a long list would be hard to follow.
export const MAX_RULES = 50;
export const MAX_RULE_TEXT_LENGTH = 100;

export const ruleIdSchema = z.uuid().brand<'RuleId'>();

// The kinds of file a rule may ask for, besides the words in the name.
export const ruleFileTypeSchema = namedCategorySchema;

// "Files sent to My files whose name has these words (and of this kind) go to that folder."
export const createRuleRequestSchema = z.object({
	nameContains: z.string().trim().min(1).max(MAX_RULE_TEXT_LENGTH),
	fileType: ruleFileTypeSchema.nullable().default(null),
	destinationId: nodeIdSchema,
});

export const updateRuleRequestSchema = z.object({ isEnabled: z.boolean() });

export const ruleSchema = z.object({
	id: ruleIdSchema,
	nameContains: z.string(),
	fileType: ruleFileTypeSchema.nullable(),
	destination: nodeLocationSchema,
	isEnabled: z.boolean(),
	// How many files it has moved so far.
	appliedCount: z.number().int().nonnegative(),
	createdAt: z.iso.datetime(),
});

// In the order they apply: the first one that matches a file moves it.
export const ruleListSchema = z.object({ items: z.array(ruleSchema) });

export const ruleParamsSchema = z.object({ ruleId: ruleIdSchema });
