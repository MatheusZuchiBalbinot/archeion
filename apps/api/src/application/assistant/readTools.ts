import { z } from 'zod';

import { nodeIdSchema, SEARCH_SCOPE, searchTypeSchema, STALE_FILE_DAYS, TRASH_RETENTION_DAYS, TRASH_SORT } from '@archeion/shared';

import { NotFoundError } from '../../domain/errors';
import type { ActivityEntry } from '../activity/activityReads';
import type { ListDriveActivityInput } from '../activity/listDriveActivity';
import type { AssistantTool } from '../ai/assistantModel';
import { quoted } from '../ai/modelText';
import { BY_NAME, WHOLE_FOLDER } from '../nodes/nodeRepository';
import type { LocatedEntry } from '../shared/located';
import type { SearchArea } from '../views/driveViews';
import { formatInstant } from './formatInstant';
import type { ToolContext } from './toolContext';
import { describeLocatedEntry, describeLocation, describeNode, formatSize, linesOr } from './toolText';

// Enough to answer and to act on; the model can narrow a search instead of paging.
const SEARCH_LIMIT = 25;
const FOLDER_LIMIT = 60;
const ACTIVITY_LIMIT = 25;
const TRASH_LIMIT = 25;
const ANY_TYPE = 'any';
// The assistant's search by name looks everywhere; its search inside files takes a scope.
const EVERYWHERE: SearchArea = { kind: SEARCH_SCOPE.everywhere };

const searchInputSchema = z.object({ query: z.string().trim().min(1).max(100), type: z.enum([ANY_TYPE, ...searchTypeSchema.options]) });
const folderInputSchema = z.object({ folderId: nodeIdSchema });

/**
 * The tools that only read the person's drive. They answer in short lines of text, with each
 * item's id so a proposal can name it.
 */
export function buildReadTools(context: ToolContext): ReadonlyArray<AssistantTool> {
	const { ownerId, timeZone, reads } = context;

	function describeLocated(entry: LocatedEntry<unknown>): string {
		return describeLocatedEntry(entry, timeZone);
	}

	function describeActivity(entry: ActivityEntry): string {
		const { event } = entry;
		const folder = event.folder === null ? '' : ` to ${describeLocation(event.folder)}`;
		const detail = event.name === null ? folder : ` as ${quoted(event.name)}`;

		return `- ${formatInstant(event.at, timeZone)} ${event.kind}${detail}: ${describeLocated(entry)}`;
	}

	async function searchItems(input: unknown): Promise<string> {
		const parsed = searchInputSchema.safeParse(input);

		if (!parsed.success) {
			return `Invalid input: ${z.prettifyError(parsed.error)}`;
		}

		const { query, type } = parsed.data;
		const searchInput = {
			ownerId,
			text: query,
			scope: EVERYWHERE,
			type: type === ANY_TYPE ? null : type,
			modifiedSince: null,
			size: null,
			cursor: undefined,
			limit: SEARCH_LIMIT,
		};
		const page = await reads.searchNodes(searchInput);
		const more = page.nextCursor === null ? '' : `\n(more results: narrow the search to see them)`;

		return linesOr(page.items.map(describeLocated), `Nothing matches ${quoted(query)}.`) + more;
	}

	async function listFolder(input: unknown): Promise<string> {
		const parsed = folderInputSchema.safeParse(input);

		if (!parsed.success) {
			return `Invalid input: ${z.prettifyError(parsed.error)}`;
		}

		try {
			const listInput = { ownerId, folderId: parsed.data.folderId, order: BY_NAME, filter: WHOLE_FOLDER, cursor: undefined, limit: FOLDER_LIMIT };
			const page = await reads.listFolderChildren(listInput);
			const more = page.nextCursor === null ? '' : `\n(the folder has more items than these ${String(FOLDER_LIMIT)})`;

			return (
				linesOr(
					page.items.map((node) => describeNode(node, timeZone)),
					'The folder is empty.',
				) + more
			);
		} catch (error) {
			if (error instanceof NotFoundError) {
				return 'No folder of this person has that id.';
			}

			throw error;
		}
	}

	async function storageOverview(): Promise<string> {
		const [usage, insights] = await Promise.all([reads.getUsage(ownerId), reads.getStorageInsights(ownerId)]);
		const byFolder = insights.byFolder.map(
			(space) => `- ${space.folder === null ? 'files at the root' : quoted(space.folder.name)}: ${formatSize(space.bytes)}`,
		);
		const copies = insights.duplicates.map((group) => `- ${group.map(describeLocated).join(' | ')}`);

		return [
			`Used ${formatSize(usage.usedBytes)} of ${formatSize(usage.quotaBytes)}; ${String(usage.itemCount)} of ${String(usage.itemLimit)} items.`,
			`Space by folder at the root:\n${linesOr(byFolder, '- none')}`,
			`Largest files:\n${linesOr(
				insights.largest.map((entry) => `- ${describeLocated(entry)}`),
				'- none',
			)}`,
			`Possible copies (same name and size):\n${linesOr(copies, '- none')}`,
			`Unchanged for ${String(STALE_FILE_DAYS)} days or more:\n${linesOr(
				insights.stale.map((entry) => `- ${describeLocated(entry)}`),
				'- none',
			)}`,
		].join('\n');
	}

	async function recentActivity(): Promise<string> {
		// The whole drive, every kind of event: what the person did lately.
		const query: ListDriveActivityInput = {
			ownerId,
			cursor: undefined,
			limit: ACTIVITY_LIMIT,
			kind: undefined,
			folderId: undefined,
			nodeId: undefined,
		};
		const page = await reads.listDriveActivity(query);

		return linesOr(page.items.map(describeActivity), 'Nothing happened yet.');
	}

	async function listTrash(): Promise<string> {
		const page = await reads.listTrash({ ownerId, text: null, sort: TRASH_SORT.recent, cursor: undefined, limit: TRASH_LIMIT });

		return linesOr(
			page.items.map((batch) => `- ${describeNode(batch.root, timeZone)}, trashed ${formatInstant(batch.trashedAt, timeZone)}`),
			'The trash is empty.',
		);
	}

	return [
		{
			name: 'search_items',
			description:
				'Finds folders and files whose name contains the text, ignoring case, anywhere in the drive (not the trash). Returns each one with its id, size, type, last change and the folder it is in.',
			inputSchema: {
				type: 'object',
				properties: {
					query: { type: 'string', description: 'Part of the name to look for, such as "contrato" or ".pdf".' },
					type: { type: 'string', description: 'Only this kind of item, or "any".', enum: [ANY_TYPE, ...searchTypeSchema.options] },
				},
				required: ['query', 'type'],
				additionalProperties: false,
			},
			run: searchItems,
		},
		{
			name: 'list_folder',
			description: 'Lists what a folder holds, folders first and by name. Use the root id from the instructions for "My files".',
			inputSchema: {
				type: 'object',
				properties: { folderId: { type: 'string', description: 'The id of the folder.' } },
				required: ['folderId'],
				additionalProperties: false,
			},
			run: listFolder,
		},
		{
			name: 'get_storage_overview',
			description: `How much space and how many items are used, the space under each folder at the root, the largest files, possible copies and files unchanged for ${String(STALE_FILE_DAYS)} days.`,
			inputSchema: { type: 'object', properties: {}, required: [], additionalProperties: false },
			run: storageOverview,
		},
		{
			name: 'list_recent_activity',
			description: 'What happened lately across the drive, newest first: items created, renamed, moved, restored, shared or given new content.',
			inputSchema: { type: 'object', properties: {}, required: [], additionalProperties: false },
			run: recentActivity,
		},
		{
			name: 'list_trash',
			description: `What is in the trash, newest first. Items there are deleted for good after ${String(TRASH_RETENTION_DAYS)} days.`,
			inputSchema: { type: 'object', properties: {}, required: [], additionalProperties: false },
			run: listTrash,
		},
	];
}
