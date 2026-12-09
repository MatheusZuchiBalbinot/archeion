import type { UserId } from '@archeion/shared';

export interface AccountEraser {
	/**
	 * Inside the owner's transaction; the objects are queued for deletion, and the user's row stays without its email nor
	 * its password.
	 */
	erase(ownerId: UserId): Promise<void>;
}
