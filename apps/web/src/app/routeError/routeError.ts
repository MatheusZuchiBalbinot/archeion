import { HTTP_STATUS } from '@archeion/shared';

export type RouteErrorKind = 'notFound' | 'newVersion' | 'offline' | 'unexpected';

// What browsers say when a page's code, fetched on demand, did not arrive: a new version was
// published since the app was loaded and the old file names no longer exist, or there is no network.
const STALE_CHUNK = /dynamically imported module|Importing a module script failed|error loading dynamically imported module/i;

/**
 * What kind of failure a route met, for the error page to say the right thing: a page that does
 * not exist, a stale app after a new version, no connection, or anything else.
 */
export function routeErrorKindOf(error: unknown): RouteErrorKind {
	if (isResponseLike(error) && error.status === HTTP_STATUS.notFound) {
		return 'notFound';
	}

	if (error instanceof Error && STALE_CHUNK.test(error.message)) {
		return navigator.onLine ? 'newVersion' : 'offline';
	}

	return 'unexpected';
}

/**
 * A short line about the error for the "technical details" disclosure: its message, never a stack.
 */
export function routeErrorMessageOf(error: unknown): string {
	if (error instanceof Error) {
		return `${error.name}: ${error.message}`;
	}

	if (isResponseLike(error)) {
		return `${String(error.status)} ${error.statusText}`;
	}

	return String(error);
}

function isResponseLike(value: unknown): value is { readonly status: number; readonly statusText: string } {
	return typeof value === 'object' && value !== null && 'status' in value && typeof value.status === 'number' && 'statusText' in value;
}
