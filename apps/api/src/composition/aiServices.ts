import type { AssistantModel } from '../application/ai/assistantModel';
import { buildManageAssistantConversation } from '../application/assistant/manageAssistantConversation';
import { buildReadKeptSummary } from '../application/assistant/readKeptSummary';
import { buildRespondToAssistant } from '../application/assistant/respondToAssistant';
import { buildSummarizeNode } from '../application/assistant/summarizeNode';
import type { AssistantReads, AssistantUseCaseReads } from '../application/assistant/toolContext';
import { buildReadDocumentBatch } from '../application/documents/readDocumentBatch';
import { buildReadFileFields } from '../application/documents/readFileFields';
import type { AppServices } from '../interfaces/http/appServices';
import type { Adapters, Repositories } from './repositories';

export type AiServices = Pick<
	AppServices,
	'respondToAssistant' | 'manageAssistantConversation' | 'summarizeNode' | 'readKeptSummary' | 'readFileFields' | 'readDocumentBatch'
>;

export type AiDependencies = {
	readonly model: AssistantModel;
	// Built field by field by the caller: nothing that changes the drive reaches the tools.
	readonly sources: AssistantUseCaseReads;
};

export function buildAiServices(
	repositories: Repositories,
	adapters: Pick<Adapters, 'productEvents' | 'clock' | 'failureLog'>,
	dependencies: AiDependencies,
): AiServices {
	const { nodes, contents, fileFields, summaries, assistantConversations: conversations } = repositories;
	const metered = { model: dependencies.model, usage: repositories.aiUsage, productEvents: adapters.productEvents, failureLog: adapters.failureLog };
	const readFileFields = buildReadFileFields({ nodes, contents, fields: fileFields, metered });
	const reads = assistantReadsOf(repositories, dependencies.sources);

	return {
		respondToAssistant: buildRespondToAssistant({ metered, reads, conversations, clock: adapters.clock }),
		manageAssistantConversation: buildManageAssistantConversation({ conversations }),
		summarizeNode: buildSummarizeNode({ nodes, contents, metered, summaries }),
		readKeptSummary: buildReadKeptSummary({ nodes, contents, summaries }),
		readFileFields,
		readDocumentBatch: buildReadDocumentBatch({ fields: fileFields, readFileFields }),
	};
}

/**
 * Each method taken out on its own, so the tools hold that function and not the repository it came
 * from: none of the repositories' writes reaches them, whatever a later tool asks for.
 */
function assistantReadsOf(repositories: Repositories, sources: AssistantUseCaseReads): AssistantReads {
	const { nodes, contents, collectionReads } = repositories;

	return {
		searchNodes: sources.searchNodes,
		listFolderChildren: sources.listFolderChildren,
		getUsage: sources.getUsage,
		getStorageInsights: sources.getStorageInsights,
		listDriveActivity: sources.listDriveActivity,
		listTrash: sources.listTrash,
		searchFileContents: sources.searchFileContents,
		manageCollections: sources.manageCollections,
		listCollectionItems: sources.listCollectionItems,
		listDocuments: sources.listDocuments,
		listNotifications: sources.listNotifications,
		rewindFolder: sources.rewindFolder,
		contents: { findContent: contents.findContent.bind(contents) },
		nodes: {
			findOwnedFolder: nodes.findOwnedFolder.bind(nodes),
			findOwnedFile: nodes.findOwnedFile.bind(nodes),
			findOwnedNodes: nodes.findOwnedNodes.bind(nodes),
			findTakenNames: nodes.findTakenNames.bind(nodes),
			listAncestry: nodes.listAncestry.bind(nodes),
		},
		collectionReads: { findContained: collectionReads.findContained.bind(collectionReads) },
	};
}
