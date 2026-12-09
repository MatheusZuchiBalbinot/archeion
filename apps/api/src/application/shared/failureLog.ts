// A failure that must not fail the work, told so it is never silent; pino's logger fits.
export type FailureLog = {
	warn(fields: object, message: string): void;
};
