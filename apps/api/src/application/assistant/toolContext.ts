import type { NodeId, UserId } from '@archeion/shared';

import type { GetUsage } from '../account/getUsage';
import type { ListDriveActivity } from '../activity/listDriveActivity';
import type { CollectionReads } from '../collections/collectionReads';
import type { ListCollectionItems } from '../collections/listCollectionItems';
import type { ManageCollections } from '../collections/manageCollections';
import type { FileContentRepository } from '../contents/fileContentRepository';
import type { ListDocuments } from '../documents/listDocuments';
import type { ListFolderChildren } from '../folders/listFolderChildren';
import type { NodeRepository } from '../nodes/nodeRepository';
import type { ListNotifications } from '../notifications/listNotifications';
import type { RewindFolder } from '../rewind/rewindFolder';
import type { ListTrash } from '../trash/listTrash';
import type { GetStorageInsights } from '../views/getStorageInsights';
import type { SearchFileContents } from '../views/searchFileContents';
import type { SearchNodes } from '../views/searchNodes';
import type { ProposalCollector } from './proposalCollector';

// The pages' own use cases the tools read with, so the same owner filter applies. Each one that also
// changes something (collections, rewind) comes as its reading part only.
export type AssistantUseCaseReads = {
	readonly searchNodes: SearchNodes;
	readonly listFolderChildren: ListFolderChildren;
	readonly getUsage: GetUsage;
	readonly getStorageInsights: GetStorageInsights;
	readonly listDriveActivity: ListDriveActivity;
	readonly listTrash: ListTrash;
	readonly searchFileContents: SearchFileContents;
	readonly manageCollections: Pick<ManageCollections, 'list'>;
	readonly listCollectionItems: ListCollectionItems;
	readonly listDocuments: ListDocuments;
	readonly listNotifications: ListNotifications;
	readonly rewindFolder: Pick<RewindFolder, 'plan'>;
};

// The lookups the proposal tools check the drive with, straight from the repositories.
export type AssistantRepositoryReads = {
	readonly contents: Pick<FileContentRepository, 'findContent'>;
	readonly nodes: Pick<NodeRepository, 'findOwnedFolder' | 'findOwnedFile' | 'findOwnedNodes' | 'findTakenNames' | 'listAncestry'>;
	readonly collectionReads: Pick<CollectionReads, 'findContained'>;
};

export type AssistantReads = AssistantUseCaseReads & AssistantRepositoryReads;

// One turn of one person: every tool built from it sees only their drive.
export type ToolContext = {
	readonly ownerId: UserId;
	readonly rootFolderId: NodeId;
	readonly timeZone: string;
	readonly reads: AssistantReads;
	readonly collector: ProposalCollector;
};
