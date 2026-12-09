import { sql } from 'drizzle-orm';

import type {
	FileUploadRepository,
	NewFileContent,
	PendingContentCreation,
} from '../../application/files/fileUploadRepository';
import { STATUS } from '../../constants/archeion';
import { lockOwner, reserveUpload } from './accountUsage';
import type { Database } from './database';
import { findOwnedFile } from './nodeRows';
import { firstRow, toNodeId } from './rowMapping';
import { nodes } from './schema';

export function createFileUploadRepository(database: Database): FileUploadRepository {
	return { createPendingContent };

	function createPendingContent(content: NewFileContent): Promise<PendingContentCreation> {
		const reservation = {
			ownerId: content.ownerId,
			itemLimit: content.itemLimit,
			quotaBytes: content.quotaBytes,
			sizeBytes: content.sizeBytes,
		};

		return database.transaction(async (transaction) => {
			// The owner's row first, as every change to the drive takes it: the file cannot go to the
			// trash between the lookup and the insert.
			await lockOwner(transaction, content.ownerId);

			const file = await findOwnedFile(transaction, content.ownerId, content.fileId);

			if (file === null) {
				return { status: 'notFound' };
			}

			// The client holds the time as the API sent it, in milliseconds, and so does the row read here.
			if (file.updatedAt.getTime() !== content.baseUpdatedAt.getTime()) {
				return { status: 'changed' };
			}

			const reserved = await reserveUpload(transaction, reservation);

			if (reserved.status !== STATUS.reserved) {
				return reserved;
			}

			// Pointing at the file, the upload holds no name of its own (the unique index leaves it out):
			// the folder and name only say where it lands if the file is gone when it completes.
			const values = {
				ownerId: content.ownerId,
				parentId: file.parentId,
				kind: 'file' as const,
				name: file.name,
				sizeBytes: content.sizeBytes,
				storageKey: content.storageKey,
				status: 'pending' as const,
				uploadExpiresAt: sql`now() + make_interval(secs => ${content.expiresInSeconds})`,
				replacesId: file.id,
			};
			const returned = await transaction
				.insert(nodes)
				.values(values)
				.returning({ id: nodes.id, uploadExpiresAt: nodes.uploadExpiresAt });
			const row = firstRow(returned, 'Inserting the upload');
			const expiresAt = row.uploadExpiresAt;

			if (expiresAt === null) {
				throw new Error('The inserted upload has no expiry');
			}

			const upload = {
				status: 'pending' as const,
				id: toNodeId(row.id),
				parentId: file.parentId,
				name: file.name,
				sizeBytes: content.sizeBytes,
				storageKey: content.storageKey,
				expiresAt,
			};

			return { status: 'created', upload };
		});
	}
}
