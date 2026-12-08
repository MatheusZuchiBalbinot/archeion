import {
	CHAT_ROLE,
	MAX_PROPOSAL_OUTCOME_LENGTH,
	MAX_PROPOSAL_OUTCOMES,
	PROPOSAL_KIND,
	type AssistantEntry,
	type AssistantProposal,
} from '@archeion/shared';

import { STATUS } from '@/constants/archeion';
import type { ApiErrorCode } from '@/domain/errors/apiErrorCode';
import { assertUnreachable } from '@/lib/assertUnreachable';

export type ProposalState =
	| { readonly status: 'pending' }
	| { readonly status: 'running' }
	| { readonly status: 'done'; readonly revokedLinkCount: number }
	| { readonly status: 'failed'; readonly error: ApiErrorCode }
	| { readonly status: 'dismissed' }
	// From before the page was reloaded: whether it was confirmed was this page's to know, so it is
	// only shown, never offered again.
	| { readonly status: 'earlier' };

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
 * What became of the cards of the last answer, a note on each, sent with the next message so the
 * model knows what was confirmed, dismissed or failed. The API keeps the conversation; only this, the
 * page's to know, goes along.
 */
export function proposalOutcomesOf(entries: ReadonlyArray<ChatEntry>): ReadonlyArray<string> {
	const lastAnswer = entries.findLast((entry) => entry.role === CHAT_ROLE.assistant);

	if (lastAnswer?.role !== CHAT_ROLE.assistant) {
		return [];
	}

	return lastAnswer.proposals
		.filter((entry) => entry.state.status !== STATUS.earlier)
		.slice(0, MAX_PROPOSAL_OUTCOMES)
		.map((entry) => noteOf(entry).slice(0, MAX_PROPOSAL_OUTCOME_LENGTH));
}

/**
 * The conversation the API kept, as the page shows it: its cards are only to be read.
 */
export function chatEntriesOf(entries: ReadonlyArray<AssistantEntry>, nextId: () => number): ReadonlyArray<ChatEntry> {
	return entries.map((entry): ChatEntry => {
		if (entry.role === CHAT_ROLE.user) {
			return { id: nextId(), role: CHAT_ROLE.user, content: entry.content };
		}

		const proposals = entry.proposals.map((proposal) => ({ id: nextId(), proposal, state: { status: STATUS.earlier } }));

		return { id: nextId(), role: CHAT_ROLE.assistant, content: entry.content, toolCalls: [], proposals };
	});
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
		case STATUS.earlier:
			return 'proposed before the page was reloaded';
		default:
			return assertUnreachable(state);
	}
}
