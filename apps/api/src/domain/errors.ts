// Expected outcomes of a use case. The HTTP layer maps each class to a status and an error
// code in one place (interfaces/http/errorHandling.ts); nothing else picks a status.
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
