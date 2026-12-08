import { ACTIVITY_KIND_EVENTS, MS_PER_DAY, nodeEventKindSchema, type NodeEventKind } from '@archeion/shared';

import { UNCONFIRMED_ACCOUNT_DAYS } from '../../constants/archeion';
import type { NodeEventLog } from '../shared/nodeEventLog';

export type PurgeOldEvents = (now: Date) => Promise<number>;

export type AlbumOpeningPurge = {
	deleteOlderThan(before: Date, limit: number): Promise<number>;
};

export type FailedSignInPurge = {
	deleteOlderThan(before: Date, limit: number): Promise<number>;
};

export type FailedTriesPurge = {
	deleteOlderThan(before: Date, limit: number): Promise<number>;
};

export type ConversationPurge = {
	deleteOlderThan(before: Date, limit: number): Promise<number>;
};

export type AccountLinkPurge = {
	deleteExpired(limit: number): Promise<number>;
};

export type UnconfirmedAccountPurge = {
	deleteUnconfirmedOlderThan(before: Date, limit: number): Promise<number>;
};

export type DomainEventPurge = {
	// Their deliveries go with them, dead ones included.
	deleteOlderThan(before: Date, limit: number): Promise<number>;
};

export type HistoryPurges = {
	readonly history: NodeEventLog;
	readonly albumOpenings: AlbumOpeningPurge;
	readonly failedSignIns: FailedSignInPurge;
	readonly failedPasswordTries: FailedTriesPurge;
	readonly assistantConversations: ConversationPurge;
	readonly accountLinks: AccountLinkPurge;
	readonly accounts: UnconfirmedAccountPurge;
	readonly domainEvents: DomainEventPurge;
};

// Who opened what, and where a failed sign-in came from, matter for a few months; what changed, and what was shared, for a year. Both
// are longer than a folder can be taken back in time, which reads the changes.
export const ACCESS_RETENTION_DAYS = 90;
export const CHANGE_RETENTION_DAYS = 365;
// The wrong passwords (of links, of sign-ins) only count within their window, an hour at most: a day is ample.
export const PASSWORD_TRIES_RETENTION_DAYS = 1;
// A conversation with the assistant left alone this long goes: it holds the drive's words.
export const CONVERSATION_RETENTION_DAYS = 30;
// The events are told and delivered within the hour; a month leaves time to look into a delivery set
// aside. The item history they wrote has its own retention.
export const DOMAIN_EVENT_RETENTION_DAYS = 30;
const DELETE_BATCH = 5000;

const ACCESS_KINDS = ACTIVITY_KIND_EVENTS.access;
const OTHER_KINDS: ReadonlyArray<NodeEventKind> = nodeEventKindSchema.options.filter((kind) => !ACCESS_KINDS.includes(kind));

/**
 * Deletes the history past its retention, the openings (of files and of albums) and the failed
 * sign-ins sooner than the changes, and the counts of wrong passwords soonest, a batch at a time
 * until nothing is left; with them the emailed links past their time, the accounts whose address
 * was never confirmed and the domain events past their month. Returns how many went.
 */
export function buildPurgeOldEvents({
	history,
	albumOpenings,
	failedSignIns,
	failedPasswordTries,
	assistantConversations,
	accountLinks,
	accounts,
	domainEvents,
}: HistoryPurges): PurgeOldEvents {
	return async function purgeOldEvents(now: Date): Promise<number> {
		const accessesBefore = new Date(now.getTime() - ACCESS_RETENTION_DAYS * MS_PER_DAY);
		const changesBefore = new Date(now.getTime() - CHANGE_RETENTION_DAYS * MS_PER_DAY);
		const accesses = await deleteAll((limit) => history.deleteOlderThan(ACCESS_KINDS, accessesBefore, limit));
		const changes = await deleteAll((limit) => history.deleteOlderThan(OTHER_KINDS, changesBefore, limit));
		const albumAccesses = await deleteAll((limit) => albumOpenings.deleteOlderThan(accessesBefore, limit));
		const signInFailures = await deleteAll((limit) => failedSignIns.deleteOlderThan(accessesBefore, limit));
		const triesBefore = new Date(now.getTime() - PASSWORD_TRIES_RETENTION_DAYS * MS_PER_DAY);
		const passwordTries = await deleteAll((limit) => failedPasswordTries.deleteOlderThan(triesBefore, limit));
		const conversationsBefore = new Date(now.getTime() - CONVERSATION_RETENTION_DAYS * MS_PER_DAY);
		const conversations = await deleteAll((limit) => assistantConversations.deleteOlderThan(conversationsBefore, limit));
		const expiredLinks = await deleteAll((limit) => accountLinks.deleteExpired(limit));
		const unconfirmedBefore = new Date(now.getTime() - UNCONFIRMED_ACCOUNT_DAYS * MS_PER_DAY);
		const unconfirmed = await deleteAll((limit) => accounts.deleteUnconfirmedOlderThan(unconfirmedBefore, limit));
		const eventsBefore = new Date(now.getTime() - DOMAIN_EVENT_RETENTION_DAYS * MS_PER_DAY);
		const events = await deleteAll((limit) => domainEvents.deleteOlderThan(eventsBefore, limit));

		return accesses + changes + albumAccesses + signInFailures + passwordTries + conversations + expiredLinks + unconfirmed + events;
	};
}

async function deleteAll(deleteBatch: (limit: number) => Promise<number>): Promise<number> {
	let total = 0;
	let deleted = DELETE_BATCH;

	while (deleted === DELETE_BATCH) {
		deleted = await deleteBatch(DELETE_BATCH);
		total += deleted;
	}

	return total;
}
