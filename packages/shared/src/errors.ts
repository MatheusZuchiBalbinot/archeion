import { z } from 'zod';

import { literalsOf } from './literals';

export type ErrorCode = z.infer<typeof errorCodeSchema>;

export type ErrorResponse = z.infer<typeof errorResponseSchema>;

// Clients branch on `code`, never on `message`: the message is for logs and humans.
const errorCodeSchema = z.enum([
	'bad_request',
	'validation_failed',
	'invalid_cursor',
	'unauthorized',
	// The email or the password of a sign-in is wrong, or the password typed again is: never which.
	'invalid_credentials',
	// A new password among the most common ones, or the account's own address.
	'password_too_weak',
	// An emailed link (confirmation, new password, new address) that expired, was used or never existed.
	'account_link_invalid',
	'forbidden',
	'not_found',
	'name_conflict',
	'invalid_move',
	'root_folder_immutable',
	'item_limit_reached',
	'restore_conflict',
	// The file changed (a new version, a rename, a move) after the upload that replaces it started.
	'version_conflict',
	'link_limit_reached',
	'rule_limit_reached',
	'collection_limit_reached',
	'collection_full',
	// An item has as many notes as it may (MAX_NOTES_PER_NODE).
	'notes_full',
	'share_password_invalid',
	'quota_exceeded',
	// The whole service holds as much as it may: no new bytes come in, for anyone, for now.
	'storage_budget_spent',
	'file_type_not_allowed',
	'upload_not_received',
	'file_content_rejected',
	'rate_limited',
	// The assistant has no model configured (no API key), or its provider refused or failed.
	'assistant_unavailable',
	'assistant_failed',
	// The model's provider declined the request under its safety rules.
	'assistant_declined',
	// Another turn of the same conversation is still on its way.
	'assistant_busy',
	// The conversation holds as many turns as it may (MAX_ASSISTANT_TURNS): a new one starts it over.
	'assistant_conversation_full',
	// A file with no text read from it (yet), or an empty folder: nothing for the model to read.
	'nothing_to_read',
	// The owner asked the model for as much as a day allows (MAX_AI_REQUESTS_PER_DAY).
	'ai_quota_reached',
	// A rewind to the future, or further back than the trash keeps things.
	'invalid_rewind_date',
	// Deleting the account or ending every session needs the password typed in the last few minutes.
	'reauthentication_required',
	// A folder with more inside than one copy takes (MAX_FOLDER_COPY_ITEMS).
	'copy_too_large',
	// The owner already has a rewind waiting or running: one at a time, so nobody fills the queue.
	'rewind_in_progress',
	// Deleting the account asks for its email typed again, and what came does not match.
	'account_confirmation_mismatch',
	// The shared demonstration account cannot do this: make something public, or end the account or
	// the other visitors' sessions.
	'demo_restricted',
	'payload_too_large',
	'unsupported_media_type',
	// The server has as much work at once as it takes: the client waits the response's Retry-After and tries again.
	'server_busy',
	'internal_error',
]);

export const ERROR_CODE = literalsOf(errorCodeSchema.options);

// `details` carries what a client needs to act on some errors, such as the conflicts of a restore.
export const errorResponseSchema = z.object({
	error: z.object({ code: errorCodeSchema, message: z.string(), details: z.unknown().optional() }),
});
