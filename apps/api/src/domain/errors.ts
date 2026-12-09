import type { RestoreConflict } from '@archeion/shared';

// The HTTP layer maps each class to a status and an error code in one place (interfaces/http/errorHandling.ts).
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

// No account takes more until some are freed.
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

// Replacing the file would drop a change made after the upload started.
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

export class LinkLimitReachedError extends Error {
	override readonly name = 'LinkLimitReachedError';
}

// Never says whether the email or the password is wrong.
export class InvalidCredentialsError extends Error {
	override readonly name = 'InvalidCredentialsError';
}

// A new password among the common ones, or the account's own address.
export class WeakPasswordError extends Error {
	override readonly name = 'WeakPasswordError';
}

export class AccountLinkInvalidError extends Error {
	override readonly name = 'AccountLinkInvalidError';
}

export class LinkPasswordInvalidError extends Error {
	override readonly name = 'LinkPasswordInvalidError';
}

// Refused fast instead of queued, so a burst never holds every other request behind it.
export class ServerBusyError extends Error {
	override readonly name = 'ServerBusyError';
}

export class AssistantUnavailableError extends Error {
	override readonly name = 'AssistantUnavailableError';
}

// Trying again later may work. It carries the tokens the rounds before the failure were charged for, so they still
// count.
export class AssistantFailedError extends Error {
	override readonly name = 'AssistantFailedError';
	readonly spentTokens: { readonly inputTokens: number; readonly outputTokens: number } | null;

	constructor(
		message: string,
		spentTokens: { readonly inputTokens: number; readonly outputTokens: number } | null = null,
		options?: ErrorOptions,
	) {
		super(message, options);
		this.spentTokens = spentTokens;
	}
}

// Asking the same again declines again; asking differently may not.
export class AssistantDeclinedError extends Error {
	override readonly name = 'AssistantDeclinedError';
}

// Two turns at once would each leave out the other's.
export class AssistantBusyError extends Error {
	override readonly name = 'AssistantBusyError';
}

export class ConversationFullError extends Error {
	override readonly name = 'ConversationFullError';
}

export class InvalidRewindDateError extends Error {
	override readonly name = 'InvalidRewindDateError';
}

export class CopyTooLargeError extends Error {
	override readonly name = 'CopyTooLargeError';
}

export class RewindInProgressError extends Error {
	override readonly name = 'RewindInProgressError';
}

export class NothingToReadError extends Error {
	override readonly name = 'NothingToReadError';
}

export class AiQuotaReachedError extends Error {
	override readonly name = 'AiQuotaReachedError';
}

export class CollectionLimitReachedError extends Error {
	override readonly name = 'CollectionLimitReachedError';
}

export class CollectionFullError extends Error {
	override readonly name = 'CollectionFullError';
}

export class NotesFullError extends Error {
	override readonly name = 'NotesFullError';
}

export class RuleLimitReachedError extends Error {
	override readonly name = 'RuleLimitReachedError';
}

export class AccountConfirmationMismatchError extends Error {
	override readonly name = 'AccountConfirmationMismatchError';
}

// What would outlast a visit or reach other visitors: a public link, deleting the account, ending sessions that are not
// its own.
export class DemoRestrictedError extends Error {
	override readonly name = 'DemoRestrictedError';
}

// Unlike a provider's failure, asking again about the same content would only give the same.
export class ModelAnswerUnusableError extends Error {
	override readonly name = 'ModelAnswerUnusableError';
}
