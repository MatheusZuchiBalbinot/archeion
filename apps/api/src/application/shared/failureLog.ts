// Where a failure that must not fail the work is told, so it is never silent; pino's logger fits.
export type FailureLog = {
	warn(fields: object, message: string): void;
};
