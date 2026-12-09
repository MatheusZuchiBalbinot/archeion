import type { NodeId } from '@archeion/shared';

import type { ManageAlbumLinks } from '../../application/albums/manageAlbumLinks';
import type { CollectFolder } from '../../application/collections/collectFolder';
import type { ManageCollections } from '../../application/collections/manageCollections';
import type { SetStarred } from '../../application/nodes/setStarred';
import type { ManageNotes } from '../../application/notes/manageNotes';
import type { ManageRules } from '../../application/rules/manageRules';
import type { CreateShareLink } from '../../application/shares/createShareLink';
import type { MoveToTrash } from '../../application/trash/moveToTrash';
import type { CreateUploadLink } from '../../application/uploadLinks/createUploadLink';
import { RULED_INVOICE, SAMPLE_TRASHED } from './driveContent';
import { uploadSample, writeFiles, type DriveWriter, type DriveWriterServices } from './sampleDrive';

export type ExtrasServices = DriveWriterServices & {
	readonly setStarred: SetStarred;
	readonly createShareLink: CreateShareLink;
	readonly createUploadLink: CreateUploadLink;
	readonly manageRules: ManageRules;
	readonly moveToTrash: MoveToTrash;
	readonly manageCollections: ManageCollections;
	readonly collectFolder: CollectFolder;
	readonly manageAlbumLinks: ManageAlbumLinks;
	readonly manageNotes: ManageNotes;
};

export type ExtrasWriter = DriveWriter & {
	readonly services: ExtrasServices;
	readonly rootFolderId: NodeId;
};

const ONE_WEEK_SECONDS = 7 * 24 * 3600;
const SEED_REQUEST_ID = 'seed';
const LEASE_NOTE = 'Reajuste pelo IPCA todo janeiro. Pedir a caução corrigida na entrega das chaves.';

/**
 * What makes a drive look lived in, after its folders and files are written: favorites, links, a
 * rule at work, the trash, a note, and the Lisbon photos as a collection shared as an album.
 */
export async function writeDriveExtras(writer: ExtrasWriter): Promise<void> {
	const { services, ownerId } = writer;

	function idOf(name: string): NodeId {
		const id = writer.made.get(name);

		if (id === undefined) {
			throw new Error(`The seed made no item named ${name}`);
		}

		return id;
	}

	for (const name of ['Contrato de aluguel.pdf', 'Roteiro Lisboa 2025.md', 'Fotos']) {
		await services.setStarred({ ownerId, nodeId: idOf(name), isStarred: true });
	}

	const curriculum = {
		ownerId,
		fileId: idOf('Currículo - Ana Souza.pdf'),
		expiresInSeconds: ONE_WEEK_SECONDS,
		password: 'curriculo',
		maxAccesses: 20,
		requestId: SEED_REQUEST_ID,
	};
	const itinerary = {
		ownerId,
		fileId: idOf('Roteiro Lisboa 2025.md'),
		expiresInSeconds: ONE_WEEK_SECONDS,
		password: null,
		maxAccesses: null,
		requestId: SEED_REQUEST_ID,
	};
	const accountantInbox = {
		ownerId,
		folderId: idOf('2026'),
		expiresInSeconds: ONE_WEEK_SECONDS,
		password: null,
		maxFiles: 50,
		requestId: SEED_REQUEST_ID,
	};

	await services.createShareLink(curriculum);
	await services.createShareLink(itinerary);
	await services.createUploadLink(accountantInbox);
	await services.manageRules.create({
		ownerId,
		nameContains: 'nota fiscal',
		fileType: 'document',
		destinationId: idOf('2026'),
	});
	await writeFiles(writer, writer.rootFolderId, [RULED_INVOICE]);

	for (const file of SAMPLE_TRASHED) {
		const trashedId = await uploadSample(writer, idOf('Trabalho'), file);

		await services.moveToTrash({ ownerId, nodeId: trashedId, requestId: SEED_REQUEST_ID });
	}

	await services.manageNotes.add({ ownerId, nodeId: idOf('Contrato de aluguel.pdf'), text: LEASE_NOTE });

	// Collected from the folder, the collection takes its first photo as the cover.
	const lisbon = await services.collectFolder({ ownerId, folderId: idOf('Lisboa 2025') });
	// Like the file links, it ends in a week: a drive seeded long ago shows it expired.
	const album = {
		ownerId,
		collectionId: lisbon.id,
		expiresInSeconds: ONE_WEEK_SECONDS,
		password: null,
		requestId: SEED_REQUEST_ID,
	};

	await services.manageAlbumLinks.create(album);
}
