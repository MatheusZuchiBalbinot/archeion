// Failures that belong to HTTP itself, not to a use case: mapped next to the domain errors.
export class UnauthenticatedError extends Error {
	override readonly name = 'UnauthenticatedError';
}

export class UntrustedOriginError extends Error {
	override readonly name = 'UntrustedOriginError';
}

// An action that cannot be undone, asked with a session opened too long ago.
export class ReauthenticationRequiredError extends Error {
	override readonly name = 'ReauthenticationRequiredError';
}

// One more event stream than a person may have open.
export class TooManyStreamsError extends Error {
	override readonly name = 'TooManyStreamsError';
}

// A password, of a public link or of an account, tried wrong too many times: the next tries wait.
export class TooManyPasswordTriesError extends Error {
	override readonly name = 'TooManyPasswordTriesError';
}
