import type { ContentSummary, NodeDetails, NodeId, UserId } from '@archeion/shared';

import { STATUS } from '../../constants/archeion';
import { excerptOf } from '../../domain/contents/excerpt';
import { NotFoundError } from '../../domain/errors';
import { READABLE_CONTENT_TYPES } from '../../domain/files/readableContent';
import type { ContentDigest, NodeSummaries } from './nodeSummaries';

export type GetNodeDetailsDependencies = {
	readonly summaries: NodeSummaries;
};

export type GetNodeDetailsInput = {
	readonly ownerId: UserId;
	readonly nodeId: NodeId;
};

export type GetNodeDetails = (input: GetNodeDetailsInput) => Promise<NodeDetails>;

// A few lines in a side panel; the preview shows the rest.
const EXCERPT_LENGTH = 280;

export function buildGetNodeDetails({ summaries }: GetNodeDetailsDependencies): GetNodeDetails {
	return async function getNodeDetails({ ownerId, nodeId }: GetNodeDetailsInput): Promise<NodeDetails> {
		const folder = await summaries.summarizeFolder(ownerId, nodeId);

		if (folder !== null) {
			return { kind: 'folder', ...folder };
		}

		const file = await summaries.summarizeFile(ownerId, nodeId);

		if (file === null) {
			throw new NotFoundError('Node not found');
		}

		const { content, ...rest } = file;

		return { kind: 'file', ...rest, content: toContentSummary(content, rest.contentType) };
	};
}

function toContentSummary(content: ContentDigest, contentType: string): ContentSummary {
	// The indexer never reads some types (an archive): such a file is not "waiting to be read".
	const isNeverRead = content.status === STATUS.unread && !READABLE_CONTENT_TYPES.includes(contentType);

	if (isNeverRead) {
		return { status: 'unreadable' };
	}

	if (content.status !== STATUS.ready) {
		return content;
	}

	return {
		status: 'ready',
		excerpt: excerptOf(content.textStart, EXCERPT_LENGTH),
		wordCount: content.wordCount,
		pageCount: content.pageCount === 0 ? null : content.pageCount,
		slideCount: content.slideCount === 0 ? null : content.slideCount,
		takenAt: content.takenAt?.toISOString() ?? null,
	};
}
