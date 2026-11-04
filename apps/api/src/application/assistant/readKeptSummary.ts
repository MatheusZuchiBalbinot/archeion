import type { NodeId, SummaryLanguage, UserId } from '@archeion/shared';

import { NotFoundError } from '../../domain/errors';
import type { FileContentRepository } from '../contents/fileContentRepository';
import type { NodeRepository } from '../nodes/nodeRepository';
import type { SummaryCache } from './summaryCache';

export type ReadKeptSummaryDependencies = {
	readonly nodes: NodeRepository;
	readonly contents: FileContentRepository;
	readonly summaries: SummaryCache;
};

export type ReadKeptSummaryInput = {
	readonly ownerId: UserId;
	readonly nodeId: NodeId;
	readonly language: SummaryLanguage;
};

export type ReadKeptSummary = (input: ReadKeptSummaryInput) => Promise<string | null>;

/**
 * The summary already made of a file's current content, without asking the model: what the panel
 * shows on opening, with or without a model set up. A folder's is never kept, so it has none.
 */
export function buildReadKeptSummary({ nodes, contents, summaries }: ReadKeptSummaryDependencies): ReadKeptSummary {
	return async function readKeptSummary(input: ReadKeptSummaryInput): Promise<string | null> {
		if ((await nodes.findOwnedFolder(input.ownerId, input.nodeId)) !== null) {
			return null;
		}

		const found = await contents.findContent(input.ownerId, input.nodeId);

		if (found === null) {
			throw new NotFoundError('Node not found');
		}

		return summaries.findCurrent(found.file, input.language);
	};
}
