import type { NodeId, UserId } from '@archeion/shared';

import type { GetUsage } from '../account/getUsage';
import type { ListDriveActivity } from '../activity/listDriveActivity';
import type { FileContentRepository } from '../contents/fileContentRepository';
import type { ListFolderChildren } from '../folders/listFolderChildren';
import type { NodeRepository } from '../nodes/nodeRepository';
import type { ListTrash } from '../trash/listTrash';
import type { GetStorageInsights } from '../views/getStorageInsights';
import type { SearchFileContents } from '../views/searchFileContents';
import type { SearchNodes } from '../views/searchNodes';
import type { ProposalCollector } from './proposalCollector';

// What the tools read with: the same use cases as the app's pages, so the same owner filter.
export type AssistantReads = {
	readonly searchNodes: SearchNodes;
	readonly listFolderChildren: ListFolderChildren;
	readonly getUsage: GetUsage;
	readonly getStorageInsights: GetStorageInsights;
	readonly listDriveActivity: ListDriveActivity;
	readonly listTrash: ListTrash;
	readonly searchFileContents: SearchFileContents;
	readonly contents: Pick<FileContentRepository, 'findContent'>;
	readonly nodes: Pick<NodeRepository, 'findOwnedFolder' | 'findOwnedFile' | 'listAncestry'>;
};

// One turn of one person: every tool built from it sees only their drive.
export type ToolContext = {
	readonly ownerId: UserId;
	readonly rootFolderId: NodeId;
	readonly timeZone: string;
	readonly reads: AssistantReads;
	readonly collector: ProposalCollector;
};
