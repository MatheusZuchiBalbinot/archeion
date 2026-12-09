import type { NodeId, UserId } from '@archeion/shared';

export interface SampleDrive {
	write(ownerId: UserId, parentId: NodeId): Promise<void>;
}
