// The words the use cases and repositories answer with to say how something went. One vocabulary
// for every outcome union, so a comparison never spells one by hand.

export const STATUS = {
	added: 'added',
	alreadyActive: 'alreadyActive',
	alreadyRevoked: 'alreadyRevoked',
	budgetSpent: 'budgetSpent',
	changed: 'changed',
	copied: 'copied',
	counted: 'counted',
	created: 'created',
	done: 'done',
	failed: 'failed',
	full: 'full',
	idle: 'idle',
	limitReached: 'limitReached',
	nodeNotFound: 'nodeNotFound',
	notFound: 'notFound',
	pending: 'pending',
	ready: 'ready',
	revoked: 'revoked',
	running: 'running',
	stale: 'stale',
	taken: 'taken',
	targetNotFound: 'targetNotFound',
	unread: 'unread',
	unreadable: 'unreadable',
} as const;
