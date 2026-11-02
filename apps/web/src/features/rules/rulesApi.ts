import { z } from 'zod';

import { API_PATHS, fillApiPath, ruleListSchema, ruleSchema, type CreateRuleRequest, type RuleDto } from '@archeion/shared';

import { getJson, requestJson, type ApiResult } from '@/api/client';

const noContentSchema = z.null();

export function listRules(): Promise<ApiResult<z.infer<typeof ruleListSchema>>> {
	return getJson(API_PATHS.rules, ruleListSchema);
}

export function createRule(request: CreateRuleRequest): Promise<ApiResult<RuleDto>> {
	return requestJson({ method: 'POST', path: API_PATHS.rules, schema: ruleSchema, body: request });
}

export function setRuleEnabled(ruleId: string, isEnabled: boolean): Promise<ApiResult<RuleDto>> {
	return requestJson({ method: 'PATCH', path: fillApiPath(API_PATHS.rule, { ruleId }), schema: ruleSchema, body: { isEnabled } });
}

export function deleteRule(ruleId: string): Promise<ApiResult<null>> {
	return requestJson({ method: 'DELETE', path: fillApiPath(API_PATHS.rule, { ruleId }), schema: noContentSchema });
}
