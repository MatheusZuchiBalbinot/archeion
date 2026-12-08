import { NodePgTransaction } from 'drizzle-orm/node-postgres';

// Only the owner's transaction (`transact`, `atomically`) or an adapter used outside one opens a
// transaction. One opened inside another is a savepoint that takes the owner's lock again for nothing,
// and hides that the flow already runs in a transaction: every test refuses it, `inSavepoint` aside.
const prototype = NodePgTransaction.prototype;
const nestedTransaction: unknown = Object.getOwnPropertyDescriptor(prototype, 'transaction')?.value;
const SAVEPOINT_ON_PURPOSE = /\bat inSavepoint\b/;

prototype.transaction = function refuseNested(this: unknown, ...args: Parameters<typeof prototype.transaction>) {
	const isOnPurpose = SAVEPOINT_ON_PURPOSE.test(new Error().stack ?? '');

	if (!isOnPurpose) {
		throw new Error('A transaction opened inside another: the adapter runs in the transaction it is given');
	}

	if (typeof nestedTransaction !== 'function') {
		throw new Error('Drizzle no longer has a transaction method to guard');
	}

	return Reflect.apply(nestedTransaction, this, args);
} as typeof prototype.transaction;
