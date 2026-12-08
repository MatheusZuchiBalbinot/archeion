import { ACCOUNT_EVENT_TYPES, ACCOUNT_LINK_PURPOSE, DOMAIN_EVENT_TYPE, type Language } from '@archeion/shared';

import { ACCOUNT_EMAIL_KIND } from '../../constants/archeion';
import type { AccountLinkId } from '../../domain/users/accountLinkId';
import { assertUnreachable } from '../../lib/assertUnreachable';
import type { EventHandler } from '../events/runDeliveries';
import { generateToken, hashToken } from '../secureTokens';
import type { AccountEvent, DomainEvent } from '../shared/domainEvents';
import type { AccountEmail, AccountMailer } from './accountMailer';
import type { AccountLinks, AccountRepository } from './ports';

export type DeliverAccountEmailDependencies = {
	readonly accounts: Pick<AccountRepository, 'findById'>;
	readonly accountLinks: Pick<AccountLinks, 'issueToken'>;
	// Already held to a few emails an hour per address.
	readonly mailer: AccountMailer;
};

/**
 * Sends the email an account event asks for, to the address the account has when it goes out. A
 * link's token is made here, at the send: an email sent again carries a new one, and only the newest
 * email's link works. An account or a link gone since (deleted, used, replaced, expired) gets nothing.
 */
export function buildDeliverAccountEmail({ accounts, accountLinks, mailer }: DeliverAccountEmailDependencies): EventHandler {
	return async function deliverAccountEmail(event: DomainEvent): Promise<void> {
		if (!isAccountEvent(event)) {
			return;
		}

		const email = await emailOf(event);

		if (email === null) {
			return;
		}

		await mailer.send(email);
	};

	async function emailOf(event: AccountEvent): Promise<AccountEmail | null> {
		const account = await accounts.findById(event.ownerId);

		if (account === null) {
			return null;
		}

		const { language } = event;
		const to = account.user.email;

		switch (event.type) {
			case DOMAIN_EVENT_TYPE.account_link_created:
				return linkEmail(event.linkId, to, language);
			case DOMAIN_EVENT_TYPE.sign_up_address_taken:
			case DOMAIN_EVENT_TYPE.email_change_address_taken:
				return { kind: ACCOUNT_EMAIL_KIND.address_in_use, to, language };
			case DOMAIN_EVENT_TYPE.email_changed:
				return { kind: ACCOUNT_EMAIL_KIND.email_changed, to: event.previousEmail, language, newEmail: to };
			case DOMAIN_EVENT_TYPE.password_changed:
				return { kind: ACCOUNT_EMAIL_KIND.password_changed, to, language };
			default:
				return assertUnreachable(event);
		}
	}

	// A new address hears of its link there; the other links go to the account's own address.
	async function linkEmail(linkId: AccountLinkId, accountEmail: string, language: Language): Promise<AccountEmail | null> {
		const token = generateToken();
		const link = await accountLinks.issueToken(linkId, hashToken(token));

		if (link === null) {
			return null;
		}

		switch (link.purpose) {
			case ACCOUNT_LINK_PURPOSE.confirm_email:
				return { kind: ACCOUNT_EMAIL_KIND.confirm_email, to: accountEmail, language, token };
			case ACCOUNT_LINK_PURPOSE.reset_password:
				return { kind: ACCOUNT_EMAIL_KIND.reset_password, to: accountEmail, language, token };
			case ACCOUNT_LINK_PURPOSE.change_email:
				return { kind: ACCOUNT_EMAIL_KIND.confirm_new_email, to: link.newEmail, language, token };
			default:
				return assertUnreachable(link);
		}
	}
}

function isAccountEvent(event: DomainEvent): event is AccountEvent {
	return ACCOUNT_EVENT_TYPES.some((type) => type === event.type);
}
