// Failures that belong to HTTP itself, not to a use case: mapped next to the domain errors.
export class UnauthenticatedError extends Error {
	override readonly name = 'UnauthenticatedError';
}

export class UntrustedOriginError extends Error {
	override readonly name = 'UntrustedOriginError';
}

// A public link's password tried wrong too many times from one address: the next tries wait.
export class TooManyPasswordTriesError extends Error {
	override readonly name = 'TooManyPasswordTriesError';
}
