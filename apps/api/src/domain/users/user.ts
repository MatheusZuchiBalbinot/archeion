import type { NodeId, UserId } from '@archeion/shared';

export type User = {
	readonly id: UserId;
	readonly email: string;
	readonly rootFolderId: NodeId;
};
