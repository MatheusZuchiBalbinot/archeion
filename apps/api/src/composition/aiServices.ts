import type { AssistantModel } from '../application/ai/assistantModel';
import { buildReadKeptSummary } from '../application/assistant/readKeptSummary';
import { buildRespondToAssistant } from '../application/assistant/respondToAssistant';
import { buildSummarizeNode } from '../application/assistant/summarizeNode';
import type { AssistantReads } from '../application/assistant/toolContext';
import { buildReadDocumentBatch } from '../application/documents/readDocumentBatch';
import { buildReadFileFields } from '../application/documents/readFileFields';
import type { AppServices } from '../interfaces/http/appServices';
import type { Adapters, Repositories } from './repositories';

export type AiServices = Pick<AppServices, 'respondToAssistant' | 'summarizeNode' | 'readKeptSummary' | 'readFileFields' | 'readDocumentBatch'>;

// The pages' own reads the assistant's tools go through, so the same owner filter applies.
export type AssistantSources = Pick<
	AppServices,
	| 'searchNodes'
	| 'listFolderChildren'
	| 'getUsage'
	| 'getStorageInsights'
	| 'listDriveActivity'
	| 'listTrash'
	| 'searchFileContents'
	| 'manageCollections'
	| 'listCollectionItems'
	| 'listDocuments'
	| 'listNotifications'
	| 'rewindFolder'
>;

export type AiDependencies = {
	readonly model: AssistantModel;
	readonly sources: AssistantSources;
};

export function buildAiServices(repositories: Repositories, adapters: Pick<Adapters, 'productEvents'>, dependencies: AiDependencies): AiServices {
	const { nodes, contents, fileFields, summaries } = repositories;
	const metered = { model: dependencies.model, usage: repositories.aiUsage, productEvents: adapters.productEvents };
	const readFileFields = buildReadFileFields({ nodes, contents, fields: fileFields, metered });
	const reads = assistantReadsOf(repositories, dependencies.sources);

	return {
		respondToAssistant: buildRespondToAssistant({ metered, reads }),
		summarizeNode: buildSummarizeNode({ nodes, contents, metered, summaries }),
		readKeptSummary: buildReadKeptSummary({ nodes, contents, summaries }),
		readFileFields,
		readDocumentBatch: buildReadDocumentBatch({ fields: fileFields, readFileFields }),
	};
}

/**
 * Named one by one, and bound to their objects, so only these reach the tools at run time: never a
 * service that changes the drive, whatever a later tool asks for. Rewinding offers only its plan.
 */
function assistantReadsOf(repositories: Repositories, sources: AssistantSources): AssistantReads {
	const { nodes, contents, collectionReads } = repositories;
	const { manageCollections, rewindFolder } = sources;

	return {
		searchNodes: sources.searchNodes,
		listFolderChildren: sources.listFolderChildren,
		getUsage: sources.getUsage,
		getStorageInsights: sources.getStorageInsights,
		listDriveActivity: sources.listDriveActivity,
		listTrash: sources.listTrash,
		searchFileContents: sources.searchFileContents,
		manageCollections: { list: manageCollections.list.bind(manageCollections) },
		listCollectionItems: sources.listCollectionItems,
		listDocuments: sources.listDocuments,
		listNotifications: sources.listNotifications,
		rewindFolder: { plan: rewindFolder.plan.bind(rewindFolder) },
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
