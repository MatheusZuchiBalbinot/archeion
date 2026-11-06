// The HTTP statuses the app names: the API answers with them and the web reads some of them back.
export const HTTP_STATUS = {
	ok: 200,
	created: 201,
	accepted: 202,
	noContent: 204,
	badRequest: 400,
	unauthorized: 401,
	forbidden: 403,
	notFound: 404,
	conflict: 409,
	tooManyRequests: 429,
	unprocessableContent: 422,
	internalServerError: 500,
	badGateway: 502,
	serviceUnavailable: 503,
} as const;
