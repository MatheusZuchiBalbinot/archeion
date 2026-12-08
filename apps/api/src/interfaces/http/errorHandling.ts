import type { FastifyBaseLogger, FastifyError, FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { hasZodFastifySchemaValidationErrors } from 'fastify-type-provider-zod';

import { HTTP_STATUS, type ErrorCode, type ErrorResponse } from '@archeion/shared';

import {
	AccountConfirmationMismatchError,
	AccountLinkInvalidError,
	AiQuotaReachedError,
	AssistantBusyError,
	AssistantDeclinedError,
	AssistantFailedError,
	AssistantUnavailableError,
	CollectionFullError,
	CollectionLimitReachedError,
	ConversationFullError,
	CopyTooLargeError,
	DemoRestrictedError,
	FileContentRejectedError,
	FileTypeNotAllowedError,
	InvalidCredentialsError,
	InvalidCursorError,
	InvalidMoveError,
	InvalidRewindDateError,
	ItemLimitReachedError,
	LinkLimitReachedError,
	LinkPasswordInvalidError,
	ModelAnswerUnusableError,
	NameConflictError,
	NotesFullError,
	NotFoundError,
	NothingToReadError,
	QuotaExceededError,
	RestoreConflictError,
	RewindInProgressError,
	RootFolderImmutableError,
	RuleLimitReachedError,
	ServerBusyError,
	StorageBudgetSpentError,
	UploadNotReceivedError,
	VersionConflictError,
	WeakPasswordError,
} from '../../domain/errors';
import {
	ReauthenticationRequiredError,
	TooManyPasswordTriesError,
	TooManyStreamsError,
	UnauthenticatedError,
	UntrustedOriginError,
} from './httpErrors';

type ErrorMapping = {
	readonly errorClass: new (...args: never[]) => Error;
	readonly status: number;
	readonly code: ErrorCode;
	readonly message: string;
	// Sent as Retry-After: how long a client waits before trying again.
	readonly retryAfterSeconds?: number;
};

// A busy server frees up within a moment: the excess of a burst, not an outage.
const BUSY_RETRY_AFTER_SECONDS = 1;

// Every expected error, in one table. The message is fixed here so that nothing internal leaks.
const ERROR_MAPPINGS: ReadonlyArray<ErrorMapping> = [
	{
		errorClass: ServerBusyError,
		status: HTTP_STATUS.serviceUnavailable,
		code: 'server_busy',
		message: 'The server is busy; try again in a moment',
		retryAfterSeconds: BUSY_RETRY_AFTER_SECONDS,
	},
	{
		errorClass: AssistantUnavailableError,
		status: HTTP_STATUS.serviceUnavailable,
		code: 'assistant_unavailable',
		message: 'The assistant is not set up on this server',
	},
	{
		errorClass: AssistantBusyError,
		status: HTTP_STATUS.conflict,
		code: 'assistant_busy',
		message: 'Another turn of this conversation is still running',
	},
	{
		errorClass: ConversationFullError,
		status: HTTP_STATUS.conflict,
		code: 'assistant_conversation_full',
		message: 'The conversation holds as many turns as it may; start a new one',
	},
	{
		errorClass: AssistantDeclinedError,
		status: HTTP_STATUS.unprocessableContent,
		code: 'assistant_declined',
		message: 'The model declined this request',
	},
	{
		errorClass: AssistantFailedError,
		status: HTTP_STATUS.badGateway,
		code: 'assistant_failed',
		message: 'The assistant could not answer; try again',
	},
	{
		errorClass: ModelAnswerUnusableError,
		status: HTTP_STATUS.badGateway,
		code: 'assistant_failed',
		message: 'The assistant gave no usable answer',
	},
	{ errorClass: InvalidCursorError, status: HTTP_STATUS.badRequest, code: 'invalid_cursor', message: 'The cursor is not valid' },
	{
		errorClass: InvalidRewindDateError,
		status: HTTP_STATUS.badRequest,
		code: 'invalid_rewind_date',
		message: 'Pick a moment in the past the trash still keeps',
	},
	{
		errorClass: AccountConfirmationMismatchError,
		status: HTTP_STATUS.badRequest,
		code: 'account_confirmation_mismatch',
		message: 'Type the account’s email to delete it',
	},
	{
		errorClass: DemoRestrictedError,
		status: HTTP_STATUS.forbidden,
		code: 'demo_restricted',
		message: 'The demonstration account cannot do this',
	},
	{ errorClass: NothingToReadError, status: HTTP_STATUS.conflict, code: 'nothing_to_read', message: 'There is no text to read yet' },
	{
		errorClass: AiQuotaReachedError,
		status: HTTP_STATUS.tooManyRequests,
		code: 'ai_quota_reached',
		message: 'The assistant has done enough for today',
	},
	{ errorClass: UnauthenticatedError, status: HTTP_STATUS.unauthorized, code: 'unauthorized', message: 'Sign in to continue' },
	// Its own code, not `unauthorized`: the web sends a person back to sign in on that one, and a wrong
	// password typed while signed in must not end the session on screen.
	{ errorClass: InvalidCredentialsError, status: HTTP_STATUS.unauthorized, code: 'invalid_credentials', message: 'Wrong email or password' },
	{
		errorClass: WeakPasswordError,
		status: HTTP_STATUS.badRequest,
		code: 'password_too_weak',
		message: 'Choose a password that is harder to guess',
	},
	{
		errorClass: AccountLinkInvalidError,
		status: HTTP_STATUS.badRequest,
		code: 'account_link_invalid',
		message: 'This link expired or was used already',
	},
	{
		errorClass: TooManyPasswordTriesError,
		status: HTTP_STATUS.tooManyRequests,
		code: 'rate_limited',
		message: 'Too many wrong passwords; wait a few minutes',
	},
	{
		errorClass: TooManyStreamsError,
		status: HTTP_STATUS.tooManyRequests,
		code: 'rate_limited',
		message: 'Too many pages open; close one and reload',
	},
	{
		errorClass: ReauthenticationRequiredError,
		status: HTTP_STATUS.unauthorized,
		code: 'reauthentication_required',
		message: 'Sign in again to confirm',
	},
	{ errorClass: UntrustedOriginError, status: HTTP_STATUS.forbidden, code: 'forbidden', message: 'The request did not come from the app' },
	{ errorClass: NotFoundError, status: HTTP_STATUS.notFound, code: 'not_found', message: 'Not found' },
	{ errorClass: NameConflictError, status: HTTP_STATUS.conflict, code: 'name_conflict', message: 'An item with this name already exists here' },
	{ errorClass: InvalidMoveError, status: HTTP_STATUS.conflict, code: 'invalid_move', message: 'A folder cannot move into itself or its subfolders' },
	{
		errorClass: RootFolderImmutableError,
		status: HTTP_STATUS.conflict,
		code: 'root_folder_immutable',
		message: 'The root folder cannot be renamed, moved or trashed',
	},
	{
		errorClass: ItemLimitReachedError,
		status: HTTP_STATUS.conflict,
		code: 'item_limit_reached',
		message: 'The item limit of this account is reached',
	},
	{
		errorClass: LinkLimitReachedError,
		status: HTTP_STATUS.conflict,
		code: 'link_limit_reached',
		message: 'This item has as many active links as it may',
	},
	{ errorClass: CopyTooLargeError, status: HTTP_STATUS.conflict, code: 'copy_too_large', message: 'The folder holds more than one copy takes' },
	{ errorClass: RewindInProgressError, status: HTTP_STATUS.conflict, code: 'rewind_in_progress', message: 'A rewind is already waiting or running' },
	{ errorClass: RuleLimitReachedError, status: HTTP_STATUS.conflict, code: 'rule_limit_reached', message: 'There are as many rules as there may be' },
	{
		errorClass: CollectionLimitReachedError,
		status: HTTP_STATUS.conflict,
		code: 'collection_limit_reached',
		message: 'There are as many collections as there may be',
	},
	{ errorClass: CollectionFullError, status: HTTP_STATUS.conflict, code: 'collection_full', message: 'The collection holds as many items as it may' },
	{ errorClass: NotesFullError, status: HTTP_STATUS.conflict, code: 'notes_full', message: 'The item has as many notes as it may' },
	{ errorClass: LinkPasswordInvalidError, status: HTTP_STATUS.unauthorized, code: 'share_password_invalid', message: 'The password is not right' },
	{ errorClass: QuotaExceededError, status: HTTP_STATUS.conflict, code: 'quota_exceeded', message: 'The file does not fit in the storage quota' },
	// Answered as unavailable, as the assistant past the service's budget: the log line it leaves is
	// what an alarm picks up.
	{
		errorClass: StorageBudgetSpentError,
		status: HTTP_STATUS.serviceUnavailable,
		code: 'storage_budget_spent',
		message: 'The service takes no new files for now',
	},
	{ errorClass: FileTypeNotAllowedError, status: HTTP_STATUS.badRequest, code: 'file_type_not_allowed', message: 'This file type is not allowed' },
	{ errorClass: UploadNotReceivedError, status: HTTP_STATUS.conflict, code: 'upload_not_received', message: 'The file was not uploaded yet' },
	{ errorClass: VersionConflictError, status: HTTP_STATUS.conflict, code: 'version_conflict', message: 'The file changed after the upload started' },
	{
		errorClass: FileContentRejectedError,
		status: HTTP_STATUS.unprocessableContent,
		code: 'file_content_rejected',
		message: 'The content of the file does not match its extension',
	},
];

// Client errors Fastify raises on its own (malformed JSON, body over the limit, wrong
// content type). Anything else in the 4xx range falls back to `bad_request`.
const FRAMEWORK_ERROR_CODES: ReadonlyMap<number, ErrorCode> = new Map([
	[413, 'payload_too_large'],
	[415, 'unsupported_media_type'],
	[429, 'rate_limited'],
]);

/**
 * The single place where errors become HTTP responses with the `{ error: { code, message } }` shape.
 */
export function registerErrorHandling(app: FastifyInstance): void {
	app.setNotFoundHandler(handleNotFound);
	app.setErrorHandler(handleError);
}

/**
 * The body of an error that happens after a response began (a turn the assistant streams): its status
 * is already sent, so only the body tells, with the same code, and the same log, as any other error.
 */
export function errorBodyOf(error: unknown, log: FastifyBaseLogger): ErrorResponse {
	const cause = error instanceof Error ? error.cause : undefined;
	const mapping = mappingOf(error) ?? mappingOf(cause);

	if (mapping === undefined) {
		log.error({ err: error }, 'unhandled error');

		return buildErrorResponse('internal_error', 'Internal server error');
	}

	if (mapping.status >= HTTP_STATUS.internalServerError) {
		log.warn({ err: error }, 'dependency failed');
	}

	return buildErrorResponse(mapping.code, mapping.message);
}

function handleNotFound(_request: FastifyRequest, reply: FastifyReply): FastifyReply {
	return reply.code(HTTP_STATUS.notFound).send(buildErrorResponse('not_found', 'Route not found'));
}

function handleError(error: FastifyError, request: FastifyRequest, reply: FastifyReply): FastifyReply {
	if (hasZodFastifySchemaValidationErrors(error)) {
		return reply.code(HTTP_STATUS.badRequest).send(buildErrorResponse('validation_failed', 'Request validation failed'));
	}

	// The one error whose response carries details: the client needs each conflict to ask what to do.
	if (error instanceof RestoreConflictError) {
		const details = { conflicts: error.conflicts };
		const body = { error: { code: 'restore_conflict' as const, message: 'Some items cannot be restored under their name', details } };

		return reply.code(HTTP_STATUS.conflict).send(body);
	}

	// A driver error comes wrapped by Drizzle, with what happened as its cause (a full pool).
	const mapping = mappingOf(error) ?? mappingOf(error.cause);

	if (mapping !== undefined) {
		// A dependency that failed (the assistant's provider) or a budget of the service spent: the
		// client gets the fixed message, the log keeps what happened.
		if (mapping.status >= HTTP_STATUS.internalServerError) {
			request.log.warn({ err: error }, 'dependency failed');
		}

		if (mapping.retryAfterSeconds !== undefined) {
			reply.header('retry-after', String(mapping.retryAfterSeconds));
		}

		return reply.code(mapping.status).send(buildErrorResponse(mapping.code, mapping.message));
	}

	const statusCode = error.statusCode ?? HTTP_STATUS.internalServerError;
	const isClientError = statusCode >= HTTP_STATUS.badRequest && statusCode < HTTP_STATUS.internalServerError;

	if (isClientError) {
		const code = FRAMEWORK_ERROR_CODES.get(statusCode) ?? 'bad_request';

		return reply.code(statusCode).send(buildErrorResponse(code, error.message));
	}

	// The detail stays in the log; the client only learns that something failed.
	request.log.error({ err: error }, 'unhandled error');

	return reply.code(HTTP_STATUS.internalServerError).send(buildErrorResponse('internal_error', 'Internal server error'));
}

function mappingOf(error: unknown): ErrorMapping | undefined {
	return ERROR_MAPPINGS.find((candidate) => error instanceof candidate.errorClass);
}

function buildErrorResponse(code: ErrorCode, message: string): ErrorResponse {
	return { error: { code, message } };
}
