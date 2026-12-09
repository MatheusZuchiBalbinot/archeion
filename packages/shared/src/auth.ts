import { z } from 'zod';

import { nodeIdSchema, userIdSchema } from './ids';
import { languageSchema } from './languages';
import { literalsOf } from './literals';

export type MeResponse = z.infer<typeof meResponseSchema>;
export type UsageResponse = z.infer<typeof usageResponseSchema>;

export type DeleteAccountRequest = z.infer<typeof deleteAccountRequestSchema>;

export type SignUpRequest = z.infer<typeof signUpRequestSchema>;
export type SignInRequest = z.infer<typeof signInRequestSchema>;
export type AccountEmailRequest = z.infer<typeof accountEmailRequestSchema>;
export type AccountLinkRequest = z.infer<typeof accountLinkRequestSchema>;
export type PasswordResetRequest = z.infer<typeof passwordResetRequestSchema>;
export type ReauthenticateRequest = z.infer<typeof reauthenticateRequestSchema>;
export type PasswordChangeRequest = z.infer<typeof passwordChangeRequestSchema>;
export type EmailChangeRequest = z.infer<typeof emailChangeRequestSchema>;
export type EmailChangeConfirmRequest = z.infer<typeof emailChangeConfirmRequestSchema>;
export type AccountAddress = z.infer<typeof accountAddressSchema>;

export type AccountLinkPurpose = (typeof ACCOUNT_LINK_PURPOSES)[number];

// The database holds the same list.
export const ACCOUNT_LINK_PURPOSES = ['confirm_email', 'reset_password', 'change_email'] as const;

export const ACCOUNT_LINK_PURPOSE = literalsOf(ACCOUNT_LINK_PURPOSES);

// The longest address SMTP carries (RFC 5321: a 256-octet path, less the angle brackets).
const MAX_EMAIL_LENGTH = 254;

// Long enough that guessing is out of reach without asking for symbols or digits, which push people
// to predictable patterns; the upper bound keeps one sign-in from costing the server a long hash.
export const MIN_PASSWORD_LENGTH = 12;
export const MAX_PASSWORD_LENGTH = 128;
// The tokens of the emailed links are 43 characters (32 random bytes in base64url): anything much
// longer is not one of them.
const MAX_ACCOUNT_LINK_TOKEN_LENGTH = 128;

// The API keeps the address as typed, trimmed and in lower case: two spellings are one account.
export const emailSchema = z.email().max(MAX_EMAIL_LENGTH);

// A new password: its length is checked here, its content (a common one, the address itself) by the API.
const newPasswordSchema = z.string().min(MIN_PASSWORD_LENGTH).max(MAX_PASSWORD_LENGTH);

// A password typed to prove who one is: any length the account could have, never a hint at the rules.
const typedPasswordSchema = z.string().min(1).max(MAX_PASSWORD_LENGTH);

const accountLinkTokenSchema = z.string().min(1).max(MAX_ACCOUNT_LINK_TOKEN_LENGTH);

// The answer is the same whether the address has an account or not: an email says the rest.
export const signUpRequestSchema = z.object({
	email: emailSchema,
	password: newPasswordSchema,
	language: languageSchema,
});

export const signInRequestSchema = z.object({ email: emailSchema, password: typedPasswordSchema });

// Asking for a link to choose a new password; the answer is the same whether the address has an account.
export const accountEmailRequestSchema = z.object({ email: emailSchema, language: languageSchema });

export const accountLinkRequestSchema = z.object({ token: accountLinkTokenSchema });

// The language is the one of the notice that the password changed.
export const passwordResetRequestSchema = z.object({
	token: accountLinkTokenSchema,
	password: newPasswordSchema,
	language: languageSchema,
});

export const reauthenticateRequestSchema = z.object({ password: typedPasswordSchema });

export const passwordChangeRequestSchema = z.object({
	currentPassword: typedPasswordSchema,
	newPassword: newPasswordSchema,
	language: languageSchema,
});

// The new address gets a link to confirm it; the change happens only then.
export const emailChangeRequestSchema = z.object({
	password: typedPasswordSchema,
	email: emailSchema,
	language: languageSchema,
});

// The link that reached the new address; the language is the one of the notice the old address gets.
export const emailChangeConfirmRequestSchema = z.object({ token: accountLinkTokenSchema, language: languageSchema });

// The account's address after an emailed link did its part, for the sign-in page to fill in. Never a
// session: whoever opens the link signs in with the password like anyone else.
export const accountAddressSchema = z.object({ email: z.string() });

// Without a model the web leaves out what would ask it, instead of failing after the click.
export const meResponseSchema = z.object({
	id: userIdSchema,
	email: z.string(),
	rootFolderId: nodeIdSchema,
	isAssistantAvailable: z.boolean(),
	acceptsDownloadOnlyFiles: z.boolean(),
	// Anyone may be in it, and it starts over now and then.
	isDemo: z.boolean(),
});

export type DemoAvailability = z.infer<typeof demoAvailabilitySchema>;

// Asked before any session, by the sign-in page: whether to offer "Try it".
export const demoAvailabilitySchema = z.object({ isAvailable: z.boolean() });

// The bytes count uploads still on their way, as the quota does.
export const usageResponseSchema = z.object({
	usedBytes: z.number().int().nonnegative(),
	quotaBytes: z.number().int().positive(),
	itemCount: z.number().int().nonnegative(),
	itemLimit: z.number().int().positive(),
	// Largest first; the trash and the earlier versions are counted apart, as what can be freed.
	byContentType: z.array(
		z.object({ contentType: z.string(), bytes: z.number().int().nonnegative(), files: z.number().int().nonnegative() }),
	),
	// Both count in the quota.
	trashBytes: z.number().int().nonnegative(),
	trashFiles: z.number().int().nonnegative(),
	versionBytes: z.number().int().nonnegative(),
	// Failed ones included.
	aiRequestsToday: z.number().int().nonnegative(),
	aiRequestsPerDay: z.number().int().positive(),
});

// The account's email typed again: deleting it cannot be undone.
export const deleteAccountRequestSchema = z.object({ confirmation: z.string().max(MAX_EMAIL_LENGTH) });

export const endedSessionsSchema = z.object({ ended: z.number().int().nonnegative() });

export type EndedSessions = z.infer<typeof endedSessionsSchema>;
