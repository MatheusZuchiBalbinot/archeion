import { z } from 'zod';

export type ErrorCode = z.infer<typeof errorCodeSchema>;

export type ErrorResponse = z.infer<typeof errorResponseSchema>;

// Clients branch on `code`, never on `message`: the message is for logs and humans.
export const errorCodeSchema = z.enum([
	'bad_request',
	'validation_failed',
	'invalid_cursor',
	'unauthorized',
	'forbidden',
	'not_found',
	'name_conflict',
	'invalid_move',
	'root_folder_immutable',
	'item_limit_reached',
	'payload_too_large',
	'unsupported_media_type',
	'internal_error',
]);

export const errorResponseSchema = z.object({ error: z.object({ code: errorCodeSchema, message: z.string() }) });
