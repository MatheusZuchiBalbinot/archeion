import { and, desc, eq, sql } from 'drizzle-orm';

import { fileVersionIdSchema, type NodeId, type UserId } from '@archeion/shared';

import type {
	FileVersion,
	FileVersionRepository,
	FileWithVersion,
	VersionTarget,
	VersionTexts,
} from '../../application/versions/fileVersionRepository';
import { STATUS } from '../../constants/archeion';
import type { StoredFile } from '../../domain/nodes/node';
import { storageKeySchema, type StorageKey } from '../../domain/nodes/storageKey';
import { lockOwner } from './accountUsage';
import type { Database, Executor } from './database';
import { removeVersions } from './fileVersionRows';
import { findOwnedFile, nodeColumns } from './nodeRows';
import { firstRow, toStoredFile } from './rowMapping';
import { fileContents, fileVersions, nodes, users } from './schema';

type VersionRow = {
	readonly id: string;
	readonly storageKey: string;
	readonly sizeBytes: number;
	readonly contentType: string;
	readonly createdAt: Date;
};

const versionColumns = {
	id: fileVersions.id,
	storageKey: fileVersions.storageKey,
	sizeBytes: fileVersions.sizeBytes,
	contentType: fileVersions.contentType,
	createdAt: fileVersions.createdAt,
};

export function createFileVersionRepository(database: Database): FileVersionRepository {
	return { list, find: (target) => findVersion(database, target), findTexts, restore, remove };

	async function list(ownerId: UserId, fileId: NodeId): Promise<ReadonlyArray<FileVersion> | null> {
		const file = await findOwnedFile(database, ownerId, fileId);

		if (file === null) {
			return null;
		}

		const rows = await database
			.select(versionColumns)
			.from(fileVersions)
			.where(eq(fileVersions.fileId, file.id))
			.orderBy(desc(fileVersions.id));

		return rows.map(toFileVersion);
	}

	async function findTexts(target: VersionTarget): Promise<VersionTexts | null> {
		const file = await findOwnedFile(database, target.ownerId, target.fileId);

		if (file === null) {
			return null;
		}

		const isFileVersion = and(eq(fileVersions.id, target.versionId), eq(fileVersions.fileId, file.id));
		const [version] = await database.select({ text: fileVersions.text }).from(fileVersions).where(isFileVersion);

		if (version === undefined) {
			return null;
		}

		// Read from the current content only: a row left from an older one says nothing of this.
		const isCurrentReading = and(
			eq(fileContents.nodeId, file.id),
			eq(fileContents.storageKey, file.storageKey),
			eq(fileContents.status, STATUS.ready),
		);
		const [current] = await database.select({ text: fileContents.text }).from(fileContents).where(isCurrentReading);

		return { earlier: version.text, current: current?.text ?? null };
	}

	// Inside the owner's transaction: a restore never interleaves with a new version of the same file,
	// nor with the trash.
	async function restore(target: VersionTarget): Promise<StoredFile | null> {
		const found = await findVersion(database, target);

		if (found === null) {
			return null;
		}

		return swapContent(database, found);
	}

	function remove(target: VersionTarget): Promise<StorageKey | null> {
		return runLocked(target.ownerId, async (transaction) => {
			const found = await findVersion(transaction, target);

			if (found === null) {
				return null;
			}

			const freedBytes = await removeVersions(transaction, target.ownerId, eq(fileVersions.id, found.version.id));

			await transaction
				.update(users)
				.set({ usedBytes: sql`${users.usedBytes} - ${freedBytes}` })
				.where(eq(users.id, target.ownerId));

			return found.version.storageKey;
		});
	}

	// The owner's row, as every move and the trash take it: a removal never interleaves with a restore.
	function runLocked<T>(ownerId: UserId, work: (transaction: Executor) => Promise<T>): Promise<T> {
		return database.transaction(async (transaction) => {
			await lockOwner(transaction, ownerId);

			return work(transaction);
		});
	}
}

async function findVersion(executor: Executor, target: VersionTarget): Promise<FileWithVersion | null> {
	const file = await findOwnedFile(executor, target.ownerId, target.fileId);

	if (file === null) {
		return null;
	}

	const isFileVersion = and(eq(fileVersions.id, target.versionId), eq(fileVersions.fileId, file.id));
	const [row] = await executor.select(versionColumns).from(fileVersions).where(isFileVersion);

	return row === undefined ? null : { file, version: toFileVersion(row) };
}

/**
 * The version's object becomes the file's, and the file's becomes a new version in its place: the
 * same objects, so the owner's bytes stay as they are.
 */
async function swapContent(executor: Executor, { file, version }: FileWithVersion): Promise<StoredFile> {
	// The version's row goes first: its storage key, unique, is about to be the file's.
	await executor.delete(fileVersions).where(eq(fileVersions.id, version.id));
	const pushedAside = {
		ownerId: file.ownerId,
		fileId: file.id,
		storageKey: file.storageKey,
		sizeBytes: file.sizeBytes,
		contentType: file.contentType,
		createdAt: file.updatedAt,
	};

	await executor.insert(fileVersions).values(pushedAside);

	const restored = {
		storageKey: version.storageKey,
		sizeBytes: version.sizeBytes,
		contentType: version.contentType,
		updatedAt: sql`now()`,
	};
	const row = firstRow(
		await executor.update(nodes).set(restored).where(eq(nodes.id, file.id)).returning(nodeColumns),
		'Restoring the version',
	);

	return toStoredFile(row);
}

function toFileVersion(row: VersionRow): FileVersion {
	return {
		id: fileVersionIdSchema.parse(row.id),
		storageKey: storageKeySchema.parse(row.storageKey),
		sizeBytes: row.sizeBytes,
		contentType: row.contentType,
		createdAt: row.createdAt,
	};
}
