import { nodeNameSchema, type NodeId, type UserId } from '@archeion/shared';

import type { SampleDrive } from '../../application/account/startWithSamples';
import type { CompleteUpload } from '../../application/files/completeUpload';
import type { StartUpload } from '../../application/files/startUpload';
import type { CreateFolder } from '../../application/folders/createFolder';
import { SAMPLE_KIND, SETTLED } from '../../constants/archeion';
import { assertUnreachable } from '../../lib/assertUnreachable';
import { SAMPLE_DRIVE, SAMPLE_ROOT_FILES, type SeedFile, type SeedFolder } from './driveContent';
import { pdfDocument, spreadsheet, wordDocument } from './sampleDocuments';
import { landscapePng } from './samplePhotos';

// The use cases a drive is written through, the same as the browser's.
export type DriveWriterServices = {
	readonly createFolder: CreateFolder;
	readonly startUpload: StartUpload;
	readonly completeUpload: CompleteUpload;
};

export type DriveWriter = {
	readonly services: DriveWriterServices;
	readonly ownerId: UserId;
	// Every file and folder made, by name, for the steps that act on one of them.
	readonly made: Map<string, NodeId>;
	// When each file should seem to have last changed, in days, for the seed to set.
	readonly ages: Map<NodeId, number>;
};

/**
 * The sample drive written into a folder of the owner's, through the app's own use cases: every
 * check of a real upload runs on it, and it counts on the quota like anything else.
 */
export function createSampleDrive(services: DriveWriterServices): SampleDrive {
	return {
		async write(ownerId: UserId, parentId: NodeId): Promise<void> {
			const writer: DriveWriter = { services, ownerId, made: new Map(), ages: new Map() };

			// One folder at a time each, all of them at once: the request ends in seconds, well within
			// what a proxy in front waits. Every write is settled before a failure is told.
			const writes = [
				...SAMPLE_DRIVE.map((folder) => writeFolders(writer, parentId, [folder])),
				writeFiles(writer, parentId, SAMPLE_ROOT_FILES),
			];
			const failure = (await Promise.allSettled(writes)).find(isRejected);

			if (failure !== undefined) {
				throw failure.reason;
			}
		},
	};
}

export async function writeFolders(
	writer: DriveWriter,
	parentId: NodeId,
	folders: ReadonlyArray<SeedFolder>,
): Promise<void> {
	for (const folder of folders) {
		const made = await writer.services.createFolder({
			ownerId: writer.ownerId,
			parentId,
			name: nodeNameSchema.parse(folder.name),
		});

		writer.made.set(folder.name, made.id);
		await writeFolders(writer, made.id, folder.folders);
		await writeFiles(writer, made.id, folder.files);
	}
}

export async function writeFiles(writer: DriveWriter, parentId: NodeId, files: ReadonlyArray<SeedFile>): Promise<void> {
	for (const file of files) {
		const id = await uploadSample(writer, parentId, file);

		writer.made.set(file.name, id);
		writer.ages.set(id, file.daysAgo);
	}
}

/**
 * The same two halves as the browser: a presigned form, the bytes posted straight to storage, then
 * the content check. A name already in the folder becomes a new version of that file.
 */
export async function uploadSample(writer: DriveWriter, parentId: NodeId, file: SeedFile): Promise<NodeId> {
	const bytes = await bytesOf(file);
	const startInput = {
		ownerId: writer.ownerId,
		parentId,
		name: nodeNameSchema.parse(file.name),
		sizeBytes: bytes.length,
		onConflict: 'replace' as const,
		uploadLinkId: null,
	};
	const ticket = await writer.services.startUpload(startInput);
	const form = new FormData();

	for (const [name, value] of Object.entries(ticket.fields)) {
		form.append(name, value);
	}

	form.append('file', new Blob([bytes]));

	const response = await fetch(ticket.url, { method: 'POST', body: form });

	if (!response.ok) {
		throw new Error(`Storage refused ${file.name}: ${String(response.status)}`);
	}

	const completed = await writer.services.completeUpload({
		ownerId: writer.ownerId,
		uploadId: ticket.uploadId,
		source: 'owner',
	});

	return completed.id;
}

async function bytesOf(file: SeedFile): Promise<Uint8Array> {
	switch (file.kind) {
		case SAMPLE_KIND.text:
			return new TextEncoder().encode(file.text);
		case SAMPLE_KIND.pdf:
			return pdfDocument(file.title, file.pages);
		case SAMPLE_KIND.word:
			return wordDocument(file.title, file.paragraphs);
		case SAMPLE_KIND.sheet:
			return spreadsheet(file.sheets);
		case SAMPLE_KIND.photo:
			return landscapePng(file.photo);
		default:
			return assertUnreachable(file);
	}
}

function isRejected(result: PromiseSettledResult<void>): result is PromiseRejectedResult {
	return result.status === SETTLED.rejected;
}
