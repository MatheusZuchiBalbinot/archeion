import type { RestoreConflict } from '@archeion/shared';

// Expected outcomes of a use case. The HTTP layer maps each class to a status and an error
// code in one place (interfaces/http/errorHandling.ts); nothing else picks a status.
export class NotFoundError extends Error {
	override readonly name = 'NotFoundError';
}

export class NameConflictError extends Error {
	override readonly name = 'NameConflictError';
}

export class InvalidMoveError extends Error {
	override readonly name = 'InvalidMoveError';
}

export class RootFolderImmutableError extends Error {
	override readonly name = 'RootFolderImmutableError';
}

export class ItemLimitReachedError extends Error {
	override readonly name = 'ItemLimitReachedError';
}

export class InvalidCursorError extends Error {
	override readonly name = 'InvalidCursorError';
}

export class QuotaExceededError extends Error {
	override readonly name = 'QuotaExceededError';
}

// The whole service holds as many bytes as it may: no account takes more until some are freed.
export class StorageBudgetSpentError extends Error {
	override readonly name = 'StorageBudgetSpentError';
}

export class FileTypeNotAllowedError extends Error {
	override readonly name = 'FileTypeNotAllowedError';
}

export class UploadNotReceivedError extends Error {
	override readonly name = 'UploadNotReceivedError';
}

export class FileContentRejectedError extends Error {
	override readonly name = 'FileContentRejectedError';
}

// The file an upload replaces changed after the upload started: replacing it would drop that change unseen.
export class VersionConflictError extends Error {
	override readonly name = 'VersionConflictError';
}

export class RestoreConflictError extends Error {
	override readonly name = 'RestoreConflictError';
	readonly conflicts: ReadonlyArray<RestoreConflict>;

	constructor(conflicts: ReadonlyArray<RestoreConflict>) {
		super(`${conflicts.length} item(s) cannot be restored under their name`);
		this.conflicts = conflicts;
	}
}

// The item already has as many active links of that kind (share, upload, album) as it may.
export class LinkLimitReachedError extends Error {
	override readonly name = 'LinkLimitReachedError';
}

// The email or the password of a sign-in does not match an account that can sign in, or the
// password typed again is not the account's. Never says which.
export class InvalidCredentialsError extends Error {
	override readonly name = 'InvalidCredentialsError';
}

// A new password among the common ones, or the account's own address.
export class WeakPasswordError extends Error {
	override readonly name = 'WeakPasswordError';
}

// The token of an emailed link expired, was used already, or was never issued.
export class AccountLinkInvalidError extends Error {
	override readonly name = 'AccountLinkInvalidError';
}

// A public link (shared file, upload or album) asks for a password and this one is not it, or none was given.
export class LinkPasswordInvalidError extends Error {
	override readonly name = 'LinkPasswordInvalidError';
}

// The server, or the database behind it, has as much work at once as it takes: refused fast instead
// of queued, so a burst never holds every other request behind it.
export class ServerBusyError extends Error {
	override readonly name = 'ServerBusyError';
}

// No model is configured for the assistant (no API key), or its provider refused the credentials.
export class AssistantUnavailableError extends Error {
	override readonly name = 'AssistantUnavailableError';
}

// The assistant's provider failed or is over its limits; trying again later may work. It carries
// the tokens the rounds before the failure were charged for, so they still count.
export class AssistantFailedError extends Error {
	override readonly name = 'AssistantFailedError';
	readonly spentTokens: { readonly inputTokens: number; readonly outputTokens: number } | null;

	constructor(message: string, spentTokens: { readonly inputTokens: number; readonly outputTokens: number } | null = null, options?: ErrorOptions) {
		super(message, options);
		this.spentTokens = spentTokens;
	}
}

// The model's provider declined the request under its safety rules. Asking the same again declines
// again; asking differently may not.
export class AssistantDeclinedError extends Error {
	override readonly name = 'AssistantDeclinedError';
}

// Another turn of the same conversation is still on its way: two at once would each leave out the
// other's.
export class AssistantBusyError extends Error {
	override readonly name = 'AssistantBusyError';
}

// The conversation holds as many turns as it may (MAX_ASSISTANT_TURNS).
export class ConversationFullError extends Error {
	override readonly name = 'ConversationFullError';
}

// A rewind to a moment in the future, or before what the trash still keeps.
export class InvalidRewindDateError extends Error {
	override readonly name = 'InvalidRewindDateError';
}

// A folder with more inside than one copy takes (MAX_FOLDER_COPY_ITEMS).
export class CopyTooLargeError extends Error {
	override readonly name = 'CopyTooLargeError';
}

// The owner asked for a rewind while another of theirs is still waiting or running.
export class RewindInProgressError extends Error {
	override readonly name = 'RewindInProgressError';
}

// The model was asked to read a file with no text read from it, or an empty folder.
export class NothingToReadError extends Error {
	override readonly name = 'NothingToReadError';
}

// The owner made as many requests to the model today as a day allows (MAX_AI_REQUESTS_PER_DAY).
export class AiQuotaReachedError extends Error {
	override readonly name = 'AiQuotaReachedError';
}

// The owner has as many collections as they may (MAX_COLLECTIONS).
export class CollectionLimitReachedError extends Error {
	override readonly name = 'CollectionLimitReachedError';
}

// The collection holds as many items as it may (MAX_COLLECTION_ITEMS).
export class CollectionFullError extends Error {
	override readonly name = 'CollectionFullError';
}

// The item has as many notes as it may (MAX_NOTES_PER_NODE).
export class NotesFullError extends Error {
	override readonly name = 'NotesFullError';
}

// The owner has as many rules as they may (MAX_RULES).
export class RuleLimitReachedError extends Error {
	override readonly name = 'RuleLimitReachedError';
}

// Deleting the account asks for its email typed again, and what was typed is not it.
export class AccountConfirmationMismatchError extends Error {
	override readonly name = 'AccountConfirmationMismatchError';
}

// The shared demonstration account tried what would outlast a visit or reach other visitors: a public
// link, deleting the account, ending sessions that are not its own.
export class DemoRestrictedError extends Error {
	override readonly name = 'DemoRestrictedError';
}

// The model answered, but with nothing usable (no fields, an empty summary): unlike a provider's
// failure, asking again about the same content would only give the same.
export class ModelAnswerUnusableError extends Error {
	override readonly name = 'ModelAnswerUnusableError';
}
