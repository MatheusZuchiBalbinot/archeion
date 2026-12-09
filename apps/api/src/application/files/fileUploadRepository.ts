import type { NodeId, UserId } from '@archeion/shared';

import type { StorageKey } from '../../domain/nodes/storageKey';
import type { ReservationRefusal } from '../shared/usageReservations';
import type { PendingUpload } from './uploadRepository';

export type NewFileContent = {
	readonly ownerId: UserId;
	readonly fileId: NodeId;
	// The file's `updatedAt` when the client read the content it changed.
	readonly baseUpdatedAt: Date;
	readonly sizeBytes: number;
	readonly storageKey: StorageKey;
	readonly expiresInSeconds: number;
	readonly itemLimit: number;
	readonly quotaBytes: number;
};

export type PendingContentCreation =
	| { readonly status: 'created'; readonly upload: PendingUpload }
	// The file is not the owner's, or is in the trash.
	| { readonly status: 'notFound' }
	// The file changed after `baseUpdatedAt`.
	| { readonly status: 'changed' }
	| ReservationRefusal;

export interface FileUploadRepository {
	// In one transaction under the owner's row. Changes nothing when it answers without an upload.
	createPendingContent(content: NewFileContent): Promise<PendingContentCreation>;
}
