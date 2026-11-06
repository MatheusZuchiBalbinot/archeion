import { z } from 'zod';

import { API_PATHS, fillPath, ruleListSchema, ruleSchema, type CreateRuleRequest, type RuleDto, type RuleId, type RuleList } from '@archeion/shared';

import { apiQuery } from '@/api/apiQuery';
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

export function setRuleEnabled(ruleId: RuleId, isEnabled: boolean): Promise<ApiResult<RuleDto>> {
	return requestJson({ method: 'PATCH', path: fillPath(API_PATHS.rule, { ruleId }), schema: ruleSchema, body: { isEnabled } });
}

export function deleteRule(ruleId: RuleId): Promise<ApiResult<null>> {
	return requestJson({ method: 'DELETE', path: fillPath(API_PATHS.rule, { ruleId }), schema: noContentSchema });
}
