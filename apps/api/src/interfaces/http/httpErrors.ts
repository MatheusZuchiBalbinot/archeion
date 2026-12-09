// Mapped next to the domain errors.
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

export class TooManyStreamsError extends Error {
	override readonly name = 'TooManyStreamsError';
}

export class TooManyPasswordTriesError extends Error {
	override readonly name = 'TooManyPasswordTriesError';
}
