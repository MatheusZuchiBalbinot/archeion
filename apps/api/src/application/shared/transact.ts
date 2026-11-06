import type { UserId } from '@archeion/shared';

/**
 * Runs `work` in one transaction that holds the owner's row before any other: whatever it writes
 * through the ports it is given commits or rolls back together, the security trail included.
 */
export type Transact<TPorts> = <T>(ownerId: UserId, work: (ports: TPorts) => Promise<T>) => Promise<T>;

/**
 * The same, for the flows that only learn whose change it is inside the transaction (signing out by
 * a token): nothing is locked first.
 */
export type Atomically<TPorts> = <T>(work: (ports: TPorts) => Promise<T>) => Promise<T>;
