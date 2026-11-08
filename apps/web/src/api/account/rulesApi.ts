import { z } from 'zod';

import {
	API_PATHS,
	fillPath,
	ruleAppliedSchema,
	ruleListSchema,
	ruleMatchesSchema,
	ruleSchema,
	type CreateRuleRequest,
	type RuleApplied,
	type RuleDto,
	type RuleFileType,
	type RuleId,
	type RuleList,
	type RuleMatches,
	type RuleMove,
	type UpdateRuleRequest,
} from '@archeion/shared';

import { apiQuery, type ApiQuery } from '@/api/apiQuery';
import { getJson, requestJson, type ApiResult } from '@/api/client';
import { QUERY_KEYS } from '@/api/queryKeys';

export const rulesQuery = apiQuery(QUERY_KEYS.rules, listRules);

const noContentSchema = z.null();

export function listRules(): Promise<ApiResult<RuleList>> {
	return getJson(API_PATHS.rules, ruleListSchema);
}

export function createRule(request: CreateRuleRequest): Promise<ApiResult<RuleDto>> {
	return requestJson({ method: 'POST', path: API_PATHS.rules, schema: ruleSchema, body: request });
}

export function updateRule(ruleId: RuleId, request: UpdateRuleRequest): Promise<ApiResult<RuleDto>> {
	return requestJson({ method: 'PATCH', path: fillPath(API_PATHS.rule, { ruleId }), schema: ruleSchema, body: request });
}

export function moveRule(ruleId: RuleId, direction: RuleMove): Promise<ApiResult<RuleDto>> {
	return requestJson({ method: 'POST', path: fillPath(API_PATHS.ruleMove, { ruleId }), schema: ruleSchema, body: { direction } });
}

export function applyRule(ruleId: RuleId): Promise<ApiResult<RuleApplied>> {
	return requestJson({ method: 'POST', path: fillPath(API_PATHS.ruleApply, { ruleId }), schema: ruleAppliedSchema });
}

// How many files in My files a rule with these words (and kind) would move now.
export function ruleMatchesQuery(nameContains: string, fileType: RuleFileType | null): ApiQuery<RuleMatches> {
	return apiQuery(QUERY_KEYS.ruleMatches(nameContains, fileType), () =>
		getJson(API_PATHS.ruleMatches, ruleMatchesSchema, { nameContains, fileType }),
	);
}

export function deleteRule(ruleId: RuleId): Promise<ApiResult<null>> {
	return requestJson({ method: 'DELETE', path: fillPath(API_PATHS.rule, { ruleId }), schema: noContentSchema });
}
