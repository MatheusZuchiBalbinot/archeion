import type { UserId } from '@archeion/shared';

import type { AuditLog } from '../shared/auditLog';

// What sending items to the trash cut: their links stop working at once.
export type EndedLinks = {
	readonly shareLinks: number;
	readonly uploadLinks: number;
	readonly folderLinks: number;
};

export type EndedLinksRecord = {
	readonly actorId: UserId;
	readonly requestId: string;
	readonly ended: EndedLinks;
};

export function endedLinkCount(ended: EndedLinks): number {
	return ended.shareLinks + ended.uploadLinks + ended.folderLinks;
}

/**
 * Ending a link is a security event wherever it happens, the same as revoking it by hand: one line
 * of the trail for each link the trash ended.
 */
export async function recordEndedLinks(auditLog: AuditLog, record: EndedLinksRecord): Promise<void> {
	const { actorId, requestId, ended } = record;

	for (let index = 0; index < ended.shareLinks; index += 1) {
		await auditLog.record({ actorId, action: 'share_link_revoked', requestId });
	}

	for (let index = 0; index < ended.uploadLinks; index += 1) {
		await auditLog.record({ actorId, action: 'upload_link_revoked', requestId });
	}

	for (let index = 0; index < ended.folderLinks; index += 1) {
		await auditLog.record({ actorId, action: 'folder_link_revoked', requestId });
	}
}
