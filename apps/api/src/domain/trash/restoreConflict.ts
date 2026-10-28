import type { NodeId, TrashBatchId } from '@archeion/shared';

// The trashed item that cannot come back under its name, and what holds that name already.
export type RestoreConflict = {
	readonly batchId: TrashBatchId;
	readonly name: string;
	readonly kind: 'folder' | 'file';
	readonly destination: { readonly id: NodeId; readonly name: string; readonly isRoot: boolean };
	readonly existing: { readonly id: NodeId; readonly kind: 'folder' | 'file' };
};
