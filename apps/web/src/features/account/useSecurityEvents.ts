import type { SecurityEventPage } from '@archeion/shared';

import { listSecurityEvents } from '@/api/account/sessionApi';
import { QUERY_KEYS } from '@/api/queryKeys';
import { usePagedList, type PagedList } from '@/api/usePagedList';

export type SecurityEvents = PagedList<SecurityEventPage>;

export function useSecurityEvents(): SecurityEvents {
	return usePagedList({ queryKey: QUERY_KEYS.securityEvents, fetchPage: listSecurityEvents });
}
