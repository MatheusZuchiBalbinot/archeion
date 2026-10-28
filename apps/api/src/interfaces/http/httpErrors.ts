// Failures that belong to HTTP itself, not to a use case: mapped next to the domain errors.
export class UnauthenticatedError extends Error {
	override readonly name = 'UnauthenticatedError';
}

export class UntrustedOriginError extends Error {
	override readonly name = 'UntrustedOriginError';
}
