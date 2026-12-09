import type { UserId } from '@archeion/shared';

/**
 * Holds the owner's row before any other: whatever `work` writes through its ports commits or rolls back together, the
 * security trail included.
 */
export type Transact<TPorts> = <T>(ownerId: UserId, work: (ports: TPorts) => Promise<T>) => Promise<T>;

/**
 * For the flows that only learn whose change it is inside the transaction (signing out by a token): nothing is locked
 * first.
 */
export type Atomically<TPorts> = <T>(work: (ports: TPorts) => Promise<T>) => Promise<T>;
