import type { Language } from '@archeion/shared';

import type { ACCOUNT_EMAIL_KIND } from '../../constants/archeion';

// The emails about the account. A token is handed out here once, inside the link the email carries,
// and never logged nor kept: the database holds only its digest.
export type AccountEmail =
	| (Addressed & { readonly kind: Kinds['confirm_email']; readonly token: string })
	| (Addressed & { readonly kind: Kinds['address_in_use'] })
	| (Addressed & { readonly kind: Kinds['reset_password']; readonly token: string })
	| (Addressed & { readonly kind: Kinds['confirm_new_email']; readonly token: string })
	| (Addressed & { readonly kind: Kinds['email_changed']; readonly newEmail: string })
	| (Addressed & { readonly kind: Kinds['password_changed'] });

/**
 * Sends the emails about the account. The adapter owns the wording, in the person's language, and
 * turns a token into the link of the app that carries it.
 */
export interface AccountMailer {
	send(email: AccountEmail): Promise<void>;
}

type Kinds = typeof ACCOUNT_EMAIL_KIND;

type Addressed = {
	readonly to: string;
	readonly language: Language;
};
