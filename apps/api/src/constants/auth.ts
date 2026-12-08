import { SECONDS_PER_HOUR, SECONDS_PER_MINUTE } from '@archeion/shared';

// The emails about an account: confirming the address of a new one, telling an address that it
// already has an account, a link to choose a new password, confirming a new address, telling the
// old address that the account moved, and telling the address that the password changed.
export const ACCOUNT_EMAIL_KIND = {
	confirm_email: 'confirm_email',
	address_in_use: 'address_in_use',
	reset_password: 'reset_password',
	confirm_new_email: 'confirm_new_email',
	email_changed: 'email_changed',
	password_changed: 'password_changed',
} as const;

// How long each emailed link works. The confirmation of a new account waits a day for the person to
// open their inbox; a new password is a door into the account, so it closes soon.
export const ACCOUNT_LINK_LIFETIME_SECONDS = {
	confirm_email: 24 * SECONDS_PER_HOUR,
	reset_password: 30 * SECONDS_PER_MINUTE,
	change_email: SECONDS_PER_HOUR,
} as const;

// An account whose address was never confirmed goes after this many days, its address free again:
// a sign-up with someone else's address cannot hold it for longer.
export const UNCONFIRMED_ACCOUNT_DAYS = 7;
