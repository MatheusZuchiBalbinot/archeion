import { z } from 'zod';

import {
	MAX_ASSISTANT_PROPOSAL_ITEMS,
	MAX_RULE_TEXT_LENGTH,
	nodeIdSchema,
	nodeNameSchema,
	ruleFileTypeSchema,
	TRASH_RETENTION_DAYS,
	type AssistantFolderRef,
	type AssistantNodeRef,
	type NodeId,
} from '@archeion/shared';

import { keepsContentType } from '../../domain/files/contentCheck';
import { isRootFolder, type DriveNode, type Folder } from '../../domain/nodes/node';
import type { AssistantTool } from '../ai/assistantModel';
import { quoted } from '../ai/modelText';
import type { ToolContext } from './toolContext';

// Either what was found, or why the proposal is not made, in words for the model.
type Lookup<TValue> = { readonly ok: true; readonly value: TValue } | { readonly ok: false; readonly reason: string };

const reasonSchema = z.string().trim().min(1).max(300);
const nodeIdsSchema = z.array(nodeIdSchema).min(1).max(MAX_ASSISTANT_PROPOSAL_ITEMS);
const createFolderInputSchema = z.object({ parentId: nodeIdSchema, name: z.string(), reason: reasonSchema });
const renameInputSchema = z.object({ nodeId: nodeIdSchema, newName: z.string(), reason: reasonSchema });
const moveInputSchema = z.object({ nodeIds: nodeIdsSchema, destinationId: nodeIdSchema, reason: reasonSchema });
const trashInputSchema = z.object({ nodeIds: nodeIdsSchema, reason: reasonSchema });
const ANY_FILE_TYPE = 'any';
const ruleInputSchema = z.object({
	nameContains: z.string().trim().min(1).max(MAX_RULE_TEXT_LENGTH),
	fileType: z.enum([ANY_FILE_TYPE, ...ruleFileTypeSchema.options]),
	destinationId: nodeIdSchema,
	reason: reasonSchema,
});
const REASON_PROPERTY = { type: 'string', description: 'One short sentence, in the person’s language, saying why: shown on the card.' } as const;
const NODE_IDS_PROPERTY = {
	type: 'array',
	description: `The ids of the items, from a read tool (at most ${String(MAX_ASSISTANT_PROPOSAL_ITEMS)}).`,
	items: { type: 'string' },
	maxItems: MAX_ASSISTANT_PROPOSAL_ITEMS,
} as const;

/**
 * The tools that prepare a change. Each checks the drive as it is now and records a proposal only
 * when it would work and change something; otherwise it tells the model why. Nothing here changes
 * the drive: the person confirms the card, and the web calls the usual endpoint.
 */
export function buildProposalTools(context: ToolContext): ReadonlyArray<AssistantTool> {
	const { ownerId, rootFolderId, reads, collector } = context;

	// Every item there, none of them the root, each once, in one read.
	async function findChangeableNodes(nodeIds: ReadonlyArray<NodeId>): Promise<Lookup<ReadonlyArray<DriveNode>>> {
		const uniqueIds = [...new Set(nodeIds)];
		const nodes = await reads.nodes.findOwnedNodes(ownerId, uniqueIds);
		const foundIds = new Set(nodes.map((node) => node.id));
		const missingId = uniqueIds.find((id) => !foundIds.has(id));

		if (missingId !== undefined) {
			return { ok: false, reason: `no item of this person has the id ${missingId} (it may be in the trash)` };
		}

		if (nodes.some(isRootFolder)) {
			return { ok: false, reason: '"My files" itself cannot be renamed, moved or trashed' };
		}

		return { ok: true, value: nodes };
	}

	async function findFolder(folderId: NodeId): Promise<Lookup<Folder>> {
		const folder = await reads.nodes.findOwnedFolder(ownerId, folderId);

		return folder === null ? { ok: false, reason: `no folder of this person has the id ${folderId}` } : { ok: true, value: folder };
	}

	async function proposeCreateFolder(input: unknown): Promise<string> {
		const parsed = createFolderInputSchema.safeParse(input);

		if (!parsed.success) {
			return notProposed(`invalid input: ${z.prettifyError(parsed.error)}`);
		}

		const name = nodeNameSchema.safeParse(parsed.data.name);

		if (!name.success) {
			return notProposed('the name is empty, too long, or has a "/" or a control character');
		}

		const parent = await findFolder(parsed.data.parentId);

		if (!parent.ok) {
			return notProposed(parent.reason);
		}

		const taken = await reads.nodes.findTakenNames(ownerId, parent.value.id, [name.data]);

		if (taken.size > 0) {
			return notProposed(`${describeFolder(parent.value)} already has an item named ${quoted(name.data)}`);
		}

		collector.add({ kind: 'createFolder', reason: parsed.data.reason, parent: folderRefOf(parent.value), name: name.data });

		return `Proposed: create the folder ${quoted(name.data)} in ${describeFolder(parent.value)}.`;
	}

	async function proposeRename(input: unknown): Promise<string> {
		const parsed = renameInputSchema.safeParse(input);

		if (!parsed.success) {
			return notProposed(`invalid input: ${z.prettifyError(parsed.error)}`);
		}

		const name = nodeNameSchema.safeParse(parsed.data.newName);

		if (!name.success) {
			return notProposed('the new name is empty, too long, or has a "/" or a control character');
		}

		const found = await findChangeableNodes([parsed.data.nodeId]);

		if (!found.ok) {
			return notProposed(found.reason);
		}

		const [node] = found.value;

		if (node === undefined) {
			return notProposed('the item was not found');
		}

		if (node.name === name.data) {
			return notProposed('the item already has that name');
		}

		const isFileOfOtherType = node.kind === 'file' && !keepsContentType(node, name.data);

		if (isFileOfOtherType) {
			return notProposed(`a file keeps an extension of its own type (${node.contentType})`);
		}

		// Another case of the same name is a new name; another item with it is a conflict.
		const isOnlyCaseChange = node.name.toLowerCase() === name.data.toLowerCase();
		const taken =
			isOnlyCaseChange || node.parentId === null ? new Set<string>() : await reads.nodes.findTakenNames(ownerId, node.parentId, [name.data]);

		if (taken.size > 0) {
			return notProposed(`the folder already has an item named ${quoted(name.data)}`);
		}

		collector.add({ kind: 'rename', reason: parsed.data.reason, node: nodeRefOf(node), newName: name.data });

		return `Proposed: rename ${quoted(node.name)} to ${quoted(name.data)}.`;
	}

	async function proposeMove(input: unknown): Promise<string> {
		const parsed = moveInputSchema.safeParse(input);

		if (!parsed.success) {
			return notProposed(`invalid input: ${z.prettifyError(parsed.error)}`);
		}

		const [found, destination] = await Promise.all([findChangeableNodes(parsed.data.nodeIds), findFolder(parsed.data.destinationId)]);

		if (!found.ok) {
			return notProposed(found.reason);
		}

		if (!destination.ok) {
			return notProposed(destination.reason);
		}

		// A folder cannot go into itself or any folder under it: the destination's path says.
		const ancestry = await reads.nodes.listAncestry(ownerId, destination.value.id);
		const pathIds = new Set([...ancestry.map((folder) => folder.id), destination.value.id]);
		const movingIntoItself = found.value.find((node) => node.kind === 'folder' && pathIds.has(node.id));

		if (movingIntoItself !== undefined) {
			return notProposed(`${quoted(movingIntoItself.name)} cannot go into itself or one of its subfolders`);
		}

		const moving = found.value.filter((node) => node.parentId !== destination.value.id);

		if (moving.length === 0) {
			return notProposed('every item is already in that folder');
		}

		const taken = await reads.nodes.findTakenNames(
			ownerId,
			destination.value.id,
			moving.map((node) => node.name),
		);
		const conflicting = moving.find((node) => taken.has(node.name));

		if (conflicting !== undefined) {
			return notProposed(`${describeFolder(destination.value)} already has an item named ${quoted(conflicting.name)}`);
		}

		collector.add({ kind: 'move', reason: parsed.data.reason, nodes: moving.map(nodeRefOf), destination: folderRefOf(destination.value) });

		return `Proposed: move ${String(moving.length)} item(s) to ${describeFolder(destination.value)}.`;
	}

	async function proposeTrash(input: unknown): Promise<string> {
		const parsed = trashInputSchema.safeParse(input);

		if (!parsed.success) {
			return notProposed(`invalid input: ${z.prettifyError(parsed.error)}`);
		}

		const found = await findChangeableNodes(parsed.data.nodeIds);

		if (!found.ok) {
			return notProposed(found.reason);
		}

		collector.add({ kind: 'trash', reason: parsed.data.reason, nodes: found.value.map(nodeRefOf) });

		return `Proposed: send ${String(found.value.length)} item(s) to the trash (kept there for ${String(TRASH_RETENTION_DAYS)} days, and undoable).`;
	}

	async function proposeRule(input: unknown): Promise<string> {
		const parsed = ruleInputSchema.safeParse(input);

		if (!parsed.success) {
			return notProposed(`invalid input: ${z.prettifyError(parsed.error)}`);
		}

		const destination = await findFolder(parsed.data.destinationId);

		if (!destination.ok) {
			return notProposed(destination.reason);
		}

		if (destination.value.id === rootFolderId) {
			return notProposed('a rule moves files out of "My files"; its destination must be another folder');
		}

		const { nameContains, fileType, reason } = parsed.data;

		collector.add({
			kind: 'createRule',
			reason,
			nameContains,
			fileType: fileType === ANY_FILE_TYPE ? null : fileType,
			destination: folderRefOf(destination.value),
		});

		return `Proposed: from now on, new files in "My files" whose name has ${quoted(nameContains)} go to ${describeFolder(destination.value)}.`;
	}

	function folderRefOf(folder: Folder): AssistantFolderRef {
		return { id: folder.id, name: folder.name, isRoot: folder.id === rootFolderId };
	}

	function describeFolder(folder: Folder): string {
		return folder.id === rootFolderId ? '"My files"' : quoted(folder.name);
	}

	return [
		{
			name: 'propose_create_folder',
			description: 'Prepares creating a folder, for the person to confirm. Checks that the parent folder exists and the name is valid.',
			inputSchema: {
				type: 'object',
				properties: {
					parentId: { type: 'string', description: 'The id of the folder to create it in (the root id for "My files").' },
					name: { type: 'string', description: 'The new folder’s name.' },
					reason: REASON_PROPERTY,
				},
				required: ['parentId', 'name', 'reason'],
				additionalProperties: false,
			},
			run: proposeCreateFolder,
		},
		{
			name: 'propose_rename',
			description: 'Prepares renaming a folder or file, for the person to confirm. A file keeps an extension of its own type.',
			inputSchema: {
				type: 'object',
				properties: {
					nodeId: { type: 'string', description: 'The id of the item.' },
					newName: { type: 'string', description: 'The new name, with the extension for a file.' },
					reason: REASON_PROPERTY,
				},
				required: ['nodeId', 'newName', 'reason'],
				additionalProperties: false,
			},
			run: proposeRename,
		},
		{
			name: 'propose_move',
			description:
				'Prepares moving folders and files into an existing folder, for the person to confirm. A folder cannot go into itself or its subfolders.',
			inputSchema: {
				type: 'object',
				properties: {
					nodeIds: NODE_IDS_PROPERTY,
					destinationId: { type: 'string', description: 'The id of the folder to move them into.' },
					reason: REASON_PROPERTY,
				},
				required: ['nodeIds', 'destinationId', 'reason'],
				additionalProperties: false,
			},
			run: proposeMove,
		},
		{
			name: 'propose_rule',
			description:
				'Prepares a rule for files to come, for the person to confirm: a new file that lands in "My files" with these words in its name (and of this kind) goes to a folder on its own. Use it for "from now on, put X in Y". Existing files are not moved: propose a move for those.',
			inputSchema: {
				type: 'object',
				properties: {
					nameContains: { type: 'string', description: 'Words the file name must contain; case and accents do not count.' },
					fileType: { type: 'string', description: 'The kind of file, or "any".', enum: [ANY_FILE_TYPE, ...ruleFileTypeSchema.options] },
					destinationId: { type: 'string', description: 'The id of the folder the files go to.' },
					reason: REASON_PROPERTY,
				},
				required: ['nameContains', 'fileType', 'destinationId', 'reason'],
				additionalProperties: false,
			},
			run: proposeRule,
		},
		{
			name: 'propose_trash',
			description: `Prepares sending folders and files to the trash, for the person to confirm. The trash keeps them ${String(TRASH_RETENTION_DAYS)} days and the move can be undone.`,
			inputSchema: {
				type: 'object',
				properties: { nodeIds: NODE_IDS_PROPERTY, reason: REASON_PROPERTY },
				required: ['nodeIds', 'reason'],
				additionalProperties: false,
			},
			run: proposeTrash,
		},
	];
}

function notProposed(reason: string): string {
	return `Not proposed: ${reason}.`;
}

function nodeRefOf(node: DriveNode): AssistantNodeRef {
	return { id: node.id, name: node.name, kind: node.kind };
}
