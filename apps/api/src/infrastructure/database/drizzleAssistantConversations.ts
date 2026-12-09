import { and, eq, inArray, isNotNull, isNull, lt, sql, type SQL } from 'drizzle-orm';
import type { AnyPgColumn } from 'drizzle-orm/pg-core';
import { z } from 'zod';

import { assistantEntrySchema, type AssistantEntry, type UserId } from '@archeion/shared';

import type {
	AssistantConversations,
	ClaimedConversation,
	ConversationKey,
	ConversationTurn,
} from '../../application/assistant/assistantConversations';
import { CONVERSATION_SCOPE } from '../../constants/archeion';
import { assertUnreachable } from '../../lib/assertUnreachable';
import { ownedBy } from './access';
import type { Database } from './database';
import { assistantConversations } from './schema';

// What the database holds is checked on the way out like any other input: a row from an older shape
// fails here, not inside the model's request.
const entriesSchema = z.array(assistantEntrySchema);
const transcriptSchema = z.array(z.unknown());

const claimedColumns = {
	id: assistantConversations.id,
	transcript: assistantConversations.transcript,
	entries: assistantConversations.entries,
};

export function createAssistantConversations(database: Database): AssistantConversations {
	return { claim, saveTurn, release, findEntries, clear, deleteOlderThan };

	// One statement: the conversation is made, or taken when no live turn holds it. Two turns sent at
	// once cannot both pass, whatever instance each lands on.
	async function claim(key: ConversationKey, staleAfterSeconds: number): Promise<ClaimedConversation | null> {
		const isFree = sql`${assistantConversations.turnStartedAt} is null or ${assistantConversations.turnStartedAt} < now() - make_interval(secs => ${staleAfterSeconds})`;
		const sessionId = key.scope.kind === CONVERSATION_SCOPE.session ? key.scope.sessionId : null;
		const [row] = await database
			.insert(assistantConversations)
			.values({ ownerId: key.ownerId, sessionId, turnStartedAt: sql`now()` })
			.onConflictDoUpdate({ ...conflictTargetOf(key), set: { turnStartedAt: sql`now()` }, setWhere: isFree })
			.returning(claimedColumns);

		if (row === undefined) {
			return null;
		}

		return {
			id: row.id,
			transcript: transcriptSchema.parse(row.transcript),
			entries: entriesSchema.parse(row.entries),
		};
	}

	async function saveTurn(turn: ConversationTurn): Promise<void> {
		const kept = {
			transcript: [...turn.transcript],
			entries: [...turn.entries],
			turnStartedAt: null,
			updatedAt: sql`now()`,
		};

		await database
			.update(assistantConversations)
			.set(kept)
			.where(and(eq(assistantConversations.id, turn.id), ownedBy(turn.ownerId, assistantConversations.ownerId)));
	}

	async function release(id: string, ownerId: UserId): Promise<void> {
		await database
			.update(assistantConversations)
			.set({ turnStartedAt: null })
			.where(and(eq(assistantConversations.id, id), ownedBy(ownerId, assistantConversations.ownerId)));
	}

	async function findEntries(key: ConversationKey): Promise<ReadonlyArray<AssistantEntry>> {
		const [row] = await database
			.select({ entries: assistantConversations.entries })
			.from(assistantConversations)
			.where(keyFilterOf(key));

		return row === undefined ? [] : entriesSchema.parse(row.entries);
	}

	async function clear(key: ConversationKey): Promise<void> {
		await database.delete(assistantConversations).where(keyFilterOf(key));
	}

	// A turn on its way keeps its conversation: the retention never takes one from under it.
	async function deleteOlderThan(before: Date, limit: number): Promise<number> {
		const isExpired = and(lt(assistantConversations.updatedAt, before), isNull(assistantConversations.turnStartedAt));
		const batch = database
			.select({ id: assistantConversations.id })
			.from(assistantConversations)
			.where(isExpired)
			.limit(limit);
		const deleted = await database
			.delete(assistantConversations)
			.where(and(isExpired, inArray(assistantConversations.id, batch)))
			.returning({ id: assistantConversations.id });

		return deleted.length;
	}
}

// The unique index each kind of conversation is held to: one per person, or one per session.
function conflictTargetOf(key: ConversationKey): { readonly target: AnyPgColumn; readonly targetWhere: SQL } {
	switch (key.scope.kind) {
		case CONVERSATION_SCOPE.account:
			return { target: assistantConversations.ownerId, targetWhere: isNull(assistantConversations.sessionId) };
		case CONVERSATION_SCOPE.session:
			return { target: assistantConversations.sessionId, targetWhere: isNotNull(assistantConversations.sessionId) };
		default:
			return assertUnreachable(key.scope);
	}
}

function keyFilterOf(key: ConversationKey): SQL | undefined {
	const isOwn = ownedBy(key.ownerId, assistantConversations.ownerId);

	switch (key.scope.kind) {
		case CONVERSATION_SCOPE.account:
			return and(isOwn, isNull(assistantConversations.sessionId));
		case CONVERSATION_SCOPE.session:
			return and(isOwn, eq(assistantConversations.sessionId, key.scope.sessionId));
		default:
			return assertUnreachable(key.scope);
	}
}
