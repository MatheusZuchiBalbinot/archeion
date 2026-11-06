import { CHAT_ROLE, MAX_ASSISTANT_MESSAGE_LENGTH, PROPOSAL_KIND, type AssistantMessage, type AssistantProposal } from '@archeion/shared';

import { STATUS } from '@/constants/archeion';
import type { ApiErrorCode } from '@/domain/errors/apiErrorCode';
import { assertUnreachable } from '@/lib/assertUnreachable';

export type ProposalState =
	| { readonly status: 'pending' }
	| { readonly status: 'running' }
	| { readonly status: 'done' }
	| { readonly status: 'failed'; readonly error: ApiErrorCode }
	| { readonly status: 'dismissed' };

export type ProposalEntry = {
	readonly id: number;
	readonly proposal: AssistantProposal;
	readonly state: ProposalState;
};

export type ChatEntry =
	| { readonly id: number; readonly role: 'user'; readonly content: string }
	| {
			readonly id: number;
			readonly role: 'assistant';
			readonly content: string;
			readonly toolCalls: ReadonlyArray<string>;
			readonly proposals: ReadonlyArray<ProposalEntry>;
	  };

/**
 * The conversation as the API takes it for the next turn: the newest messages that fit, starting
 * with one of the person's. An answer carries a note on each card it made and what became of it,
 * so the model knows what was confirmed, dismissed or failed.
 */
export function messagesForTurn(entries: ReadonlyArray<ChatEntry>, maxMessages: number): ReadonlyArray<AssistantMessage> {
	const messages = entries.map(toMessage).filter((message) => message.content !== '');
	const newest = messages.slice(-maxMessages);
	const firstFromPerson = newest.findIndex((message) => message.role === CHAT_ROLE.user);

	return firstFromPerson === -1 ? [] : newest.slice(firstFromPerson);
}

function toMessage(entry: ChatEntry): AssistantMessage {
	if (entry.role === CHAT_ROLE.user) {
		return { role: 'user', content: entry.content.slice(0, MAX_ASSISTANT_MESSAGE_LENGTH) };
	}

	const notes = entry.proposals.map(noteOf);
	const content = [entry.content, ...notes].filter((part) => part !== '').join('\n');

	return { role: 'assistant', content: content.slice(0, MAX_ASSISTANT_MESSAGE_LENGTH) };
}

// In English, like the tools: it is for the model, never shown.
function noteOf(entry: ProposalEntry): string {
	return `[Card: ${summaryOf(entry.proposal)}: ${outcomeOf(entry.state)}]`;
}

function summaryOf(proposal: AssistantProposal): string {
	switch (proposal.kind) {
		case PROPOSAL_KIND.createFolder:
			return `create folder "${proposal.name}" in ${proposal.parent.isRoot ? 'My files' : `"${proposal.parent.name}"`}`;
		case PROPOSAL_KIND.rename:
			return `rename "${proposal.node.name}" to "${proposal.newName}"`;
		case PROPOSAL_KIND.move:
			return `move ${String(proposal.nodes.length)} item(s) to ${proposal.destination.isRoot ? 'My files' : `"${proposal.destination.name}"`}`;
		case PROPOSAL_KIND.trash:
			return `send ${String(proposal.nodes.length)} item(s) to the trash`;
		case PROPOSAL_KIND.addToCollection:
			return `add ${String(proposal.nodes.length)} item(s) to the collection "${proposal.collection.name}"`;
		case PROPOSAL_KIND.rewind:
			return `take ${proposal.folder.isRoot ? 'My files' : `"${proposal.folder.name}"`} back to ${proposal.at}`;
		case PROPOSAL_KIND.createRule:
			return `rule: new files named with "${proposal.nameContains}" go to "${proposal.destination.name}"`;
		default:
			return assertUnreachable(proposal);
	}
}

function outcomeOf(state: ProposalState): string {
	switch (state.status) {
		case STATUS.pending:
			return 'not confirmed yet';
		case STATUS.running:
			return 'being carried out';
		case STATUS.done:
			return 'confirmed and done';
		case STATUS.failed:
			return `confirmed but failed (${state.error})`;
		case STATUS.dismissed:
			return 'dismissed by the person';
		default:
			return assertUnreachable(state);
	}
}
