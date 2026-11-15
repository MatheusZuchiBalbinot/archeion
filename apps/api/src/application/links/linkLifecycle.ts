import type { AuditAction, UserId } from '@archeion/shared';

import { STATUS } from '../../constants/archeion';
import { LinkLimitReachedError, NotFoundError } from '../../domain/errors';
import type { AuditLog } from '../shared/auditLog';
import type { Transact } from '../shared/transact';

// What making a link of any kind comes to: the link, or why there is none.
export type LinkCreation<TLink> =
	{ readonly status: 'created'; readonly link: TLink } | { readonly status: 'targetNotFound' } | { readonly status: 'limitReached' };

// What revoking a link of any kind comes to; `revoked` is what the kind tells of the link it ended.
export type LinkRevocation<TRevoked> =
	{ readonly status: 'revoked'; readonly revoked: TRevoked } | { readonly status: 'alreadyRevoked' } | { readonly status: 'notFound' };

export type LinkTrail = {
	readonly auditLog: AuditLog;
};

export type CreateLinkFlow<TPorts extends LinkTrail, TLink> = {
	readonly transact: Transact<TPorts>;
	readonly ownerId: UserId;
	readonly requestId: string;
	readonly createdAction: AuditAction;
	// Finds what the link opens, checks the kind's limit and inserts it, under the owner's lock.
	readonly create: (ports: TPorts) => Promise<LinkCreation<TLink>>;
};

export type RevokeLinkFlow<TPorts extends LinkTrail, TRevoked> = {
	readonly transact: Transact<TPorts>;
	readonly ownerId: UserId;
	readonly requestId: string;
	readonly revokedAction: AuditAction;
	readonly revoke: (ports: TPorts) => Promise<LinkRevocation<TRevoked>>;
};

/**
 * Makes a link of any kind in the owner's transaction, its line of the trail with it. Returns the
 * link; throws NotFoundError for a target that is not the owner's and LinkLimitReachedError past the
 * kind's limit. The secrets are made before, out of the lock: Argon2 is slow on purpose.
 */
export async function createLinkWithTrail<TPorts extends LinkTrail, TLink>(flow: CreateLinkFlow<TPorts, TLink>): Promise<TLink> {
	async function createWithTrail(ports: TPorts): Promise<LinkCreation<TLink>> {
		const creation = await flow.create(ports);

		if (creation.status === STATUS.created) {
			await ports.auditLog.record({ actorId: flow.ownerId, action: flow.createdAction, requestId: flow.requestId });
		}

		return creation;
	}

	const creation = await flow.transact(flow.ownerId, createWithTrail);

	if (creation.status === STATUS.targetNotFound) {
		throw new NotFoundError('Not found');
	}

	if (creation.status === STATUS.limitReached) {
		throw new LinkLimitReachedError('This item has as many active links as it may');
	}

	return creation.link;
}

/**
 * Revokes a link of any kind in the owner's transaction, its line of the trail with it. Revoking twice
 * is a no-op (null); someone else's link, or none, is NotFoundError.
 */
export async function revokeLinkWithTrail<TPorts extends LinkTrail, TRevoked>(flow: RevokeLinkFlow<TPorts, TRevoked>): Promise<TRevoked | null> {
	async function revokeWithTrail(ports: TPorts): Promise<LinkRevocation<TRevoked>> {
		const revocation = await flow.revoke(ports);

		if (revocation.status === STATUS.revoked) {
			await ports.auditLog.record({ actorId: flow.ownerId, action: flow.revokedAction, requestId: flow.requestId });
		}

		return revocation;
	}

	const revocation = await flow.transact(flow.ownerId, revokeWithTrail);

	if (revocation.status === STATUS.notFound) {
		throw new NotFoundError('Link not found');
	}

	return revocation.status === STATUS.revoked ? revocation.revoked : null;
}
