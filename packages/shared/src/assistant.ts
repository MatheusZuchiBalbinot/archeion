import { z } from 'zod';

import { collectionIdSchema } from './collections';
import { errorResponseSchema } from './errors';
import { nodeKindSchema } from './folders';
import { nodeIdSchema } from './ids';
import { languageSchema } from './languages';
import { literalsOf, type Literals } from './literals';
import { rewindItemIdsSchema } from './rewind';
import { ruleFileTypeSchema } from './rules';
import { nodeLocationSchema } from './views';

export type AssistantMessage = z.infer<typeof assistantMessageSchema>;

export type AssistantTurnRequest = z.input<typeof assistantTurnRequestSchema>;

export type AssistantProposal = z.infer<typeof assistantProposalSchema>;

export type AssistantNodeRef = z.infer<typeof assistantNodeRefSchema>;

export type AssistantFolderRef = z.infer<typeof assistantFolderRefSchema>;

export type AssistantReply = z.infer<typeof assistantReplySchema>;

export type AssistantEntry = z.infer<typeof assistantEntrySchema>;

export type AssistantConversation = z.infer<typeof assistantConversationSchema>;

export type AssistantStreamEvent = z.infer<typeof assistantStreamEventSchema>;

export const MAX_ASSISTANT_MESSAGE_LENGTH = 4000;
// The turns one conversation holds: past them the person starts a new one. The model's side stays
// short on its own (older turns are summed up), so this bounds what is kept, not what is sent.
export const MAX_ASSISTANT_TURNS = 100;
// What became of the cards of the last turn, told to the model with the next message: as many as a
// turn proposes at most, each a line.
export const MAX_PROPOSAL_OUTCOMES = 25;
export const MAX_PROPOSAL_OUTCOME_LENGTH = 500;
// The most items one proposal may touch: enough to tidy a folder, few enough to read in a card.
export const MAX_ASSISTANT_PROPOSAL_ITEMS = 25;

const chatRoleSchema = z.enum(['user', 'assistant']);

export const CHAT_ROLE = literalsOf(chatRoleSchema.options);

const assistantMessageSchema = z.object({
	role: chatRoleSchema,
	content: z.string().trim().min(1).max(MAX_ASSISTANT_MESSAGE_LENGTH),
});

// The person's new message: the API keeps the conversation, so a turn sends only what is new.
export const assistantTurnRequestSchema = z.object({
	message: z.string().trim().min(1).max(MAX_ASSISTANT_MESSAGE_LENGTH),
	// Since the last turn: which cards the person confirmed, dismissed or saw fail, so the model knows.
	proposalOutcomes: z.array(z.string().trim().min(1).max(MAX_PROPOSAL_OUTCOME_LENGTH)).max(MAX_PROPOSAL_OUTCOMES).default([]),
	// The person's IANA time zone, from the browser, to read "yesterday" and show times right.
	timeZone: z.string().min(1).max(64).default('UTC'),
});

// An item a proposal acts on, as it was when proposed: the card names it without another request.
const assistantNodeRefSchema = z.object({ id: nodeIdSchema, name: z.string(), kind: nodeKindSchema });

// A folder as a destination; the root has an empty name, shown under its own label.
const assistantFolderRefSchema = nodeLocationSchema;

/**
 * A change the assistant prepared and never made. The web shows it as a card; confirming it calls
 * the same endpoints as the rest of the app, with their checks.
 */
export const assistantProposalSchema = z.discriminatedUnion('kind', [
	z.object({ kind: z.literal('createFolder'), reason: z.string(), parent: assistantFolderRefSchema, name: z.string() }),
	z.object({ kind: z.literal('rename'), reason: z.string(), node: assistantNodeRefSchema, newName: z.string() }),
	z.object({
		kind: z.literal('move'),
		reason: z.string(),
		nodes: z.array(assistantNodeRefSchema).min(1).max(MAX_ASSISTANT_PROPOSAL_ITEMS),
		destination: assistantFolderRefSchema,
	}),
	z.object({ kind: z.literal('trash'), reason: z.string(), nodes: z.array(assistantNodeRefSchema).min(1).max(MAX_ASSISTANT_PROPOSAL_ITEMS) }),
	z.object({
		kind: z.literal('addToCollection'),
		reason: z.string(),
		nodes: z.array(assistantNodeRefSchema).min(1).max(MAX_ASSISTANT_PROPOSAL_ITEMS),
		collection: z.object({ id: collectionIdSchema, name: z.string() }),
	}),
	// The folder and below back to a moment; `itemIds` is the plan as proposed, all a confirmation changes.
	z.object({
		kind: z.literal('rewind'),
		reason: z.string(),
		folder: assistantFolderRefSchema,
		at: z.iso.datetime(),
		itemIds: rewindItemIdsSchema,
	}),
	z.object({
		kind: z.literal('createRule'),
		reason: z.string(),
		nameContains: z.string(),
		fileType: ruleFileTypeSchema.nullable(),
		destination: assistantFolderRefSchema,
	}),
]);

export const PROPOSAL_KIND = {
	createFolder: 'createFolder',
	rename: 'rename',
	move: 'move',
	trash: 'trash',
	addToCollection: 'addToCollection',
	rewind: 'rewind',
	createRule: 'createRule',
} as const satisfies Literals<AssistantProposal['kind']>;

export const assistantReplySchema = z.object({
	reply: z.string(),
	proposals: z.array(assistantProposalSchema),
	// The tools the model called this turn, in order, so the person sees what it looked at.
	toolCalls: z.array(z.string()),
});

// One message of the conversation as the page shows it. Proposals of earlier turns come back to be
// read: whether they were confirmed was the page's to know, so none is offered again.
export const assistantEntrySchema = z.discriminatedUnion('role', [
	z.object({ role: z.literal(CHAT_ROLE.user), content: z.string() }),
	z.object({ role: z.literal(CHAT_ROLE.assistant), content: z.string(), proposals: z.array(assistantProposalSchema) }),
]);

export const assistantConversationSchema = z.object({ entries: z.array(assistantEntrySchema) });

const streamEventKindSchema = z.enum(['text', 'tool', 'reply', 'error']);

export const STREAM_EVENT = literalsOf(streamEventKindSchema.options);

/**
 * What a turn sends while it runs, one server-sent event each: the answer's text as it is written, the
 * tool the model is using, then the whole reply, or the error that ended the turn instead, in the
 * same shape as any error of the API.
 */
export const assistantStreamEventSchema = z.discriminatedUnion('type', [
	z.object({ type: z.literal(STREAM_EVENT.text), delta: z.string() }),
	z.object({ type: z.literal(STREAM_EVENT.tool), name: z.string() }),
	z.object({ type: z.literal(STREAM_EVENT.reply), reply: assistantReplySchema }),
	z.object({ type: z.literal(STREAM_EVENT.error), ...errorResponseSchema.shape }),
]);

export type SummaryLanguage = z.infer<typeof summaryLanguageSchema>;

export type SummaryResponse = z.infer<typeof summaryResponseSchema>;

export type KeptSummaryResponse = z.infer<typeof keptSummaryResponseSchema>;

// The summary comes in the person's language.
export const summaryLanguageSchema = languageSchema;

export const summaryRequestSchema = z.object({ language: summaryLanguageSchema });

// Plain text, a few lines; never HTML.
export const summaryResponseSchema = z.object({ summary: z.string() });

// The one made before, if any: null when the file was never summed up in that language.
export const keptSummaryResponseSchema = z.object({ summary: z.string().nullable() });
