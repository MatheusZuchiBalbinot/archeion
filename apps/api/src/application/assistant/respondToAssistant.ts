import { CHAT_ROLE, MAX_ASSISTANT_TURNS, type AssistantEntry, type AssistantProposal, type NodeId, type UserId } from '@archeion/shared';

import { AssistantBusyError, ConversationFullError } from '../../domain/errors';
import { converseFor, type MeteredModel } from '../ai/aiUsage';
import type { ConversationRequest, TurnProgress } from '../ai/assistantModel';
import type { Clock } from '../shared/clock';
import type { AssistantConversations, ClaimedConversation, ConversationScope } from './assistantConversations';
import { buildAssistantPrompt, buildTurnContext } from './assistantPrompt';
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
	readonly conversations: AssistantConversations;
	readonly clock: Clock;
};

export type AssistantTurnInput = {
	readonly ownerId: UserId;
	readonly rootFolderId: NodeId;
	readonly scope: ConversationScope;
	// The person's new message; the conversation before it is kept here, not sent by the page.
	readonly message: string;
	// What became of the last turn's cards, for the model only: the conversation shows the message alone.
	readonly proposalOutcomes: ReadonlyArray<string>;
	readonly timeZone: string;
	readonly onProgress: (progress: TurnProgress) => void;
};

export type AssistantTurn = {
	readonly reply: string;
	readonly proposals: ReadonlyArray<AssistantProposal>;
	readonly toolCalls: ReadonlyArray<string>;
};

export type RespondToAssistant = (input: AssistantTurnInput) => Promise<AssistantTurn>;

const FALLBACK_TIME_ZONE = 'UTC';
// Past the longest a turn may take, a turn's mark on its conversation was left by one that died.
const STALE_TURN_SECONDS = 600;

/**
 * One turn of the assistant: the model reads the person's drive through tools scoped to them and
 * may prepare changes, which come back as proposals and are never carried out here. The conversation
 * is kept here, whole, and one turn runs at a time on it; a turn that fails leaves it as it was.
 */
export function buildRespondToAssistant({ metered, reads, conversations, clock }: RespondToAssistantDependencies): RespondToAssistant {
	return async function respondToAssistant(input: AssistantTurnInput): Promise<AssistantTurn> {
		const key = { ownerId: input.ownerId, scope: input.scope };
		const conversation = await conversations.claim(key, STALE_TURN_SECONDS);

		if (conversation === null) {
			throw new AssistantBusyError('Another turn of this conversation is still running');
		}

		try {
			return await runTurn(input, conversation);
		} catch (error) {
			await conversations.release(conversation.id, input.ownerId);

			throw error;
		}
	};

	async function runTurn(input: AssistantTurnInput, conversation: ClaimedConversation): Promise<AssistantTurn> {
		if (turnsIn(conversation.entries) >= MAX_ASSISTANT_TURNS) {
			throw new ConversationFullError('The conversation holds as many turns as it may');
		}

		const timeZone = knownTimeZoneOr(input.timeZone, FALLBACK_TIME_ZONE);
		const collector = createProposalCollector();
		const context: ToolContext = { ownerId: input.ownerId, rootFolderId: input.rootFolderId, timeZone, reads, collector };
		const tools = [...buildReadTools(context), ...buildContentTools(context), ...buildLibraryTools(context), ...buildProposalTools(context)];
		const request: ConversationRequest = {
			systemPrompt: buildAssistantPrompt(input.rootFolderId),
			messages: [{ role: CHAT_ROLE.user, content: modelMessageOf(input) }],
			tools,
			turnContext: buildTurnContext(clock(), timeZone),
			outputSchema: null,
			transcript: conversation.transcript,
			onProgress: input.onProgress,
		};
		const result = await converseFor(metered, input.ownerId, request);
		const proposals = collector.list();
		const newEntries: ReadonlyArray<AssistantEntry> = [
			{ role: CHAT_ROLE.user, content: input.message },
			{ role: CHAT_ROLE.assistant, content: result.text, proposals: [...proposals] },
		];
		const turn = { id: conversation.id, ownerId: input.ownerId, transcript: result.transcript, entries: [...conversation.entries, ...newEntries] };

		await conversations.saveTurn(turn);

		return { reply: result.text, proposals, toolCalls: result.toolCalls };
	}
}

// The cards' outcomes come first, so the model reads the message knowing what was done.
function modelMessageOf(input: AssistantTurnInput): string {
	return [...input.proposalOutcomes, input.message].join('\n\n');
}

function turnsIn(entries: ReadonlyArray<AssistantEntry>): number {
	return entries.filter((entry) => entry.role === CHAT_ROLE.user).length;
}
