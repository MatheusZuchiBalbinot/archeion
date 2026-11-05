import { z } from 'zod';

import {
	collectionIdSchema,
	documentKindSchema,
	MAX_ASSISTANT_PROPOSAL_ITEMS,
	MAX_COLLECTION_ITEMS,
	MAX_REWIND_DAYS,
	nodeIdSchema,
	type AssistantNodeRef,
	type AssistantProposal,
	type CollectionId,
} from '@archeion/shared';

import { InvalidRewindDateError, NotFoundError } from '../../domain/errors';
import { isRootFolder, type DriveNode } from '../../domain/nodes/node';
import { assertUnreachable } from '../../lib/assertUnreachable';
import type { AssistantTool } from '../ai/assistantModel';
import { quoted } from '../ai/modelText';
import type { CollectionView } from '../collections/collectionRepository';
import type { DocumentEntry } from '../documents/documentReads';
import type { Notification } from '../notifications/notifications';
import type { LocatedEntry } from '../shared/located';
import { formatInstant } from './formatInstant';
import type { ToolContext } from './toolContext';
import { describeLocation, describeNode, linesOr } from './toolText';

// Enough to answer with; a longer list is narrowed by its filters instead of paged.
const COLLECTION_ITEMS_LIMIT = 60;
const DOCUMENTS_LIMIT = 40;
const ANY = 'any';
const CENTS_PER_UNIT = 100;
const MONTH_PATTERN = /^\d{4}-(0[1-9]|1[0-2])$/;

const reasonSchema = z.string().trim().min(1).max(300);
const collectionInputSchema = z.object({ collectionId: collectionIdSchema });
const documentsInputSchema = z.object({
	kind: z.enum([ANY, ...documentKindSchema.options]),
	month: z.union([z.literal(ANY), z.string().regex(MONTH_PATTERN)]),
	minAmount: z.number().int().min(0),
});
const addToCollectionInputSchema = z.object({
	nodeIds: z.array(nodeIdSchema).min(1).max(MAX_ASSISTANT_PROPOSAL_ITEMS),
	collectionId: collectionIdSchema,
	reason: reasonSchema,
});
const rewindInputSchema = z.object({ folderId: nodeIdSchema, at: z.iso.datetime({ offset: true }), reason: reasonSchema });
const REASON_PROPERTY = { type: 'string', description: 'One short sentence, in the person’s language, saying why: shown on the card.' } as const;
const NO_INPUT = { type: 'object', properties: {}, required: [], additionalProperties: false } as const;

/**
 * The tools over what gathers the drive across folders: collections, the documents whose fields were
 * read, the notifications, and the two changes that go with them (adding to a collection, taking a
 * folder back in time), proposed for the person to confirm like every other change.
 */
export function buildLibraryTools(context: ToolContext): ReadonlyArray<AssistantTool> {
	const { ownerId, timeZone, reads, collector } = context;

	function describeLocated(entry: LocatedEntry<unknown>): string {
		return `${describeNode(entry.node, timeZone)} in ${describeLocation(entry.location)}`;
	}

	async function findCollection(collectionId: CollectionId): Promise<CollectionView | null> {
		const collections = await reads.manageCollections.list(ownerId);

		return collections.find((collection) => collection.id === collectionId) ?? null;
	}

	async function listCollections(): Promise<string> {
		const collections = await reads.manageCollections.list(ownerId);

		return linesOr(
			collections.map((collection) => `- collection ${quoted(collection.name)} (id ${collection.id}, ${String(collection.itemCount)} items)`),
			'There are no collections yet.',
		);
	}

	async function listCollectionItems(input: unknown): Promise<string> {
		const parsed = collectionInputSchema.safeParse(input);

		if (!parsed.success) {
			return `Invalid input: ${z.prettifyError(parsed.error)}`;
		}

		try {
			const page = await reads.listCollectionItems({
				ownerId,
				collectionId: parsed.data.collectionId,
				cursor: undefined,
				limit: COLLECTION_ITEMS_LIMIT,
			});

			return linesOr(
				page.items.map((entry) => `- ${describeLocated(entry)}`),
				'The collection is empty.',
			);
		} catch (error) {
			if (error instanceof NotFoundError) {
				return 'No collection of this person has that id.';
			}

			throw error;
		}
	}

	async function listDocuments(input: unknown): Promise<string> {
		const parsed = documentsInputSchema.safeParse(input);

		if (!parsed.success) {
			return `Invalid input: ${z.prettifyError(parsed.error)}`;
		}

		const { kind, month, minAmount } = parsed.data;
		const query = {
			ownerId,
			sort: 'date',
			kind: kind === ANY ? null : kind,
			month: month === ANY ? null : month,
			minAmountCents: minAmount === 0 ? null : minAmount * CENTS_PER_UNIT,
			cursor: undefined,
			limit: DOCUMENTS_LIMIT,
		} as const;
		const page = await reads.listDocuments(query);
		const more = page.nextCursor === null ? '' : '\n(more documents: narrow by kind or month to see them)';

		return linesOr(page.items.map(describeDocument), 'No document with its fields read matches.') + more;
	}

	function describeDocument(entry: DocumentEntry): string {
		const { fields } = entry;
		const amount = fields.amountCents === null ? 'no amount' : `${(fields.amountCents / CENTS_PER_UNIT).toFixed(2)} ${fields.currency ?? ''}`.trim();
		const dated = fields.documentDate === null ? '' : `, dated ${fields.documentDate}`;
		const due = fields.dueDate === null ? '' : `, due ${fields.dueDate}`;
		const party = fields.counterparty === null ? '' : `, other party ${quoted(fields.counterparty)}`;

		return `- ${fields.documentKind}, ${amount}${dated}${due}${party}: ${describeLocated(entry)}`;
	}

	async function listNotifications(): Promise<string> {
		const list = await reads.listNotifications({ ownerId });

		return linesOr(list.items.map(describeNotification), 'Nothing to tell.');
	}

	function describeNotification(notice: Notification): string {
		const at = formatInstant(notice.at, timeZone);
		const isNew = notice.isUnread ? ' (new)' : '';

		switch (notice.kind) {
			case 'linkOpened':
				return `- ${at}${isNew}: opened ${String(notice.count)} times through its link: ${describeLocated(notice.item)}`;
			case 'filesReceived':
				return `- ${at}${isNew}: ${String(notice.count)} files received through an upload link in ${describeLocation(notice.folder)}`;
			case 'albumOpened':
				return `- ${at}${isNew}: the collection ${quoted(notice.collection.name)} opened ${String(notice.count)} times as an album`;
			case 'uploadLinkEnding':
				return `- request for files ends ${at}: ${describeLocation(notice.folder)}, ${String(notice.filesReceived)} files received so far`;
			case 'linkExpiring':
				return `- link ends ${at}: ${describeLocated(notice.item)}`;
			default:
				return assertUnreachable(notice);
		}
	}

	async function proposeAddToCollection(input: unknown): Promise<string> {
		const parsed = addToCollectionInputSchema.safeParse(input);

		if (!parsed.success) {
			return notProposed(`invalid input: ${z.prettifyError(parsed.error)}`);
		}

		const collection = await findCollection(parsed.data.collectionId);

		if (collection === null) {
			return notProposed(`no collection of this person has the id ${parsed.data.collectionId}`);
		}

		const uniqueIds = [...new Set(parsed.data.nodeIds)];
		const found = await reads.nodes.findOwnedNodes(ownerId, uniqueIds);
		const nodes = found.filter((node) => !isRootFolder(node));

		if (nodes.length !== uniqueIds.length) {
			return notProposed('some id is not an item of this person outside the trash, or is "My files" itself');
		}

		const contained = await reads.collectionReads.findContained(ownerId, collection.id, uniqueIds);
		const adding = nodes.filter((node) => !contained.has(node.id));

		if (adding.length === 0) {
			return notProposed('every item is already in the collection');
		}

		if (collection.itemCount + adding.length > MAX_COLLECTION_ITEMS) {
			return notProposed(`a collection holds at most ${String(MAX_COLLECTION_ITEMS)} items`);
		}

		const proposal: AssistantProposal = {
			kind: 'addToCollection',
			reason: parsed.data.reason,
			nodes: adding.map(nodeRefOf),
			collection: { id: collection.id, name: collection.name },
		};

		collector.add(proposal);

		return `Proposed: add ${String(adding.length)} items to the collection ${quoted(collection.name)}.`;
	}

	async function proposeRewind(input: unknown): Promise<string> {
		const parsed = rewindInputSchema.safeParse(input);

		if (!parsed.success) {
			return notProposed(`invalid input: ${z.prettifyError(parsed.error)}`);
		}

		const folder = await reads.nodes.findOwnedFolder(ownerId, parsed.data.folderId);

		if (folder === null) {
			return notProposed(`no folder of this person has the id ${parsed.data.folderId}`);
		}

		const at = new Date(parsed.data.at);

		try {
			const plan = await reads.rewindFolder.plan({ ownerId, folderId: folder.id, at });
			const changes = plan.versions.length + plan.restores.length + plan.removals.length;

			if (changes === 0) {
				return notProposed('nothing in the folder changed since that moment');
			}

			const folderRef = { id: folder.id, name: folder.name, isRoot: isRootFolder(folder) };

			collector.add({ kind: 'rewind', reason: parsed.data.reason, folder: folderRef, at: at.toISOString(), changes });

			return `Proposed: take ${isRootFolder(folder) ? 'My files' : quoted(folder.name)} back to ${formatInstant(at, timeZone)}, ${String(changes)} items changing (renames and moves are not undone).`;
		} catch (error) {
			if (error instanceof InvalidRewindDateError) {
				return notProposed(`the moment must be in the past and within the last ${String(MAX_REWIND_DAYS)} days`);
			}

			throw error;
		}
	}

	return [
		{
			name: 'list_collections',
			description: 'The person’s collections (items gathered under a name from anywhere, without moving them), with their ids and sizes.',
			inputSchema: NO_INPUT,
			run: listCollections,
		},
		{
			name: 'list_collection_items',
			description: 'What one collection holds, each item with the folder it is in.',
			inputSchema: {
				type: 'object',
				properties: { collectionId: { type: 'string', description: 'The id of the collection, from list_collections.' } },
				required: ['collectionId'],
				additionalProperties: false,
			},
			run: listCollectionItems,
		},
		{
			name: 'list_documents',
			description:
				'The documents whose fields were read (invoices, receipts, bills, contracts, statements), newest by their own date first, with kind, amount, currency, dates and the other party. Use it for questions such as "how much did I spend on electricity this year".',
			inputSchema: {
				type: 'object',
				properties: {
					kind: { type: 'string', description: 'Only this kind of document, or "any".', enum: [ANY, ...documentKindSchema.options] },
					month: { type: 'string', description: 'Only documents dated in this month, as "YYYY-MM", or "any".' },
					minAmount: { type: 'integer', description: 'Only documents of at least this amount, in whole units; 0 for any.', minimum: 0 },
				},
				required: ['kind', 'month', 'minAmount'],
				additionalProperties: false,
			},
			run: listDocuments,
		},
		{
			name: 'list_notifications',
			description:
				'What the drive has to tell: files opened through a link, files received through an upload link, albums opened, links about to end.',
			inputSchema: NO_INPUT,
			run: listNotifications,
		},
		{
			name: 'propose_add_to_collection',
			description: 'Prepares adding folders and files to one of the person’s collections, for the person to confirm. Nothing is moved.',
			inputSchema: {
				type: 'object',
				properties: {
					nodeIds: {
						type: 'array',
						description: `The ids of the items, from a read tool (at most ${String(MAX_ASSISTANT_PROPOSAL_ITEMS)}).`,
						items: { type: 'string' },
						maxItems: MAX_ASSISTANT_PROPOSAL_ITEMS,
					},
					collectionId: { type: 'string', description: 'The id of the collection, from list_collections.' },
					reason: REASON_PROPERTY,
				},
				required: ['nodeIds', 'collectionId', 'reason'],
				additionalProperties: false,
			},
			run: proposeAddToCollection,
		},
		{
			name: 'propose_rewind',
			description: `Prepares taking a folder and everything below it back to how it was at a moment of the last ${String(MAX_REWIND_DAYS)} days, for the person to confirm: the content of each file, what was deleted since and what was made since. Renames and moves are not undone, and every step can be undone itself.`,
			inputSchema: {
				type: 'object',
				properties: {
					folderId: { type: 'string', description: 'The id of the folder.' },
					at: { type: 'string', description: 'The moment, as an ISO 8601 date and time with its offset, such as "2026-10-20T18:00:00-03:00".' },
					reason: REASON_PROPERTY,
				},
				required: ['folderId', 'at', 'reason'],
				additionalProperties: false,
			},
			run: proposeRewind,
		},
	];
}

function notProposed(reason: string): string {
	return `Not proposed: ${reason}.`;
}

function nodeRefOf(node: DriveNode): AssistantNodeRef {
	return { id: node.id, name: node.name, kind: node.kind };
}
