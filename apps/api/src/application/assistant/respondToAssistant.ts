import type { AssistantMessage, AssistantProposal, NodeId, UserId } from '@archeion/shared';

import { converseFor, type MeteredModel } from '../ai/aiUsage';
import type { Clock } from '../shared/clock';
import { buildAssistantPrompt } from './assistantPrompt';
import { buildContentTools } from './contentTools';
import { knownTimeZoneOr } from './formatInstant';
import { buildLibraryTools } from './libraryTools';
import { createProposalCollector } from './proposalCollector';
import { buildProposalTools } from './proposalTools';
import { buildReadTools } from './readTools';
import type { AssistantReads, ToolContext } from './toolContext';

export type RespondToAssistantDependencies = {
	readonly metered: MeteredModel;
	readonly reads: AssistantReads;
	readonly clock: Clock;
};

export type AssistantTurnInput = {
	readonly ownerId: UserId;
	readonly rootFolderId: NodeId;
	// Ends with the person's message; the API keeps no conversation between turns.
	readonly messages: ReadonlyArray<AssistantMessage>;
	readonly timeZone: string;
};

export type AssistantTurn = {
	readonly reply: string;
	readonly proposals: ReadonlyArray<AssistantProposal>;
	readonly toolCalls: ReadonlyArray<string>;
};

export type RespondToAssistant = (input: AssistantTurnInput) => Promise<AssistantTurn>;

const FALLBACK_TIME_ZONE = 'UTC';

/**
 * One turn of the assistant: the model reads the person's drive through tools scoped to them and
 * may prepare changes, which come back as proposals and are never carried out here.
 */
export function buildRespondToAssistant({ metered, reads, clock }: RespondToAssistantDependencies): RespondToAssistant {
	return async function respondToAssistant(input: AssistantTurnInput): Promise<AssistantTurn> {
		const timeZone = knownTimeZoneOr(input.timeZone, FALLBACK_TIME_ZONE);
		const collector = createProposalCollector();
		const context: ToolContext = { ownerId: input.ownerId, rootFolderId: input.rootFolderId, timeZone, reads, collector };
		const systemPrompt = buildAssistantPrompt({ now: clock(), timeZone, rootFolderId: input.rootFolderId });
		const tools = [...buildReadTools(context), ...buildContentTools(context), ...buildLibraryTools(context), ...buildProposalTools(context)];
		const result = await converseFor(metered, input.ownerId, { systemPrompt, messages: input.messages, tools });

		return { reply: result.text, proposals: collector.list(), toolCalls: result.toolCalls };
	};
}
