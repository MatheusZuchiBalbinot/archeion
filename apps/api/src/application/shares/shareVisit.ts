import { hashToken } from '../secureTokens';
import { ACCESS_QUIET_MS } from '../shared/nodeEventLog';
import type { RecentVisit } from './shareLinkRepository';

// How long one access lasts a browser: the same stretch the file's history keeps one line for.
export const SHARE_VISIT_QUIET_MS = ACCESS_QUIET_MS;

// The visit as the repository sees it: the cookie's digest, never the cookie.
export function recentVisitOf(visitId: string): RecentVisit {
	return { visitHash: hashToken(visitId), quietMs: SHARE_VISIT_QUIET_MS };
}
