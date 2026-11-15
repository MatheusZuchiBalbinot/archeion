// The parts of Node's request and response the check reads and writes. `originalUrl` is the address as
// asked: by the time the check runs, the dev server's fallback may have rewritten `url` to the page.
export type AskedRequest = { readonly url?: string; readonly originalUrl?: string };

export type MissingFileResponse = { statusCode: number; end: () => void };

// A path ending in an extension names a file; no page of the app has a dot in its path.
const FILE_PATH = /\.[^/]+$/;
const APP_PAGE = '/index.html';
// Not HTTP_STATUS from the shared package: the Vite config loads this file, and its loader cannot
// follow the package's extensionless imports.
const NOT_FOUND = 404;

/**
 * For the Vite dev and preview servers, after the files they have and before their fallback to the
 * app's page: a file they do not have is a 404. Answered with the page, a missing robots.txt, llms.txt
 * or /.well-known manifest reads to crawlers and agents as a file full of HTML.
 */
export function refuseMissingFile(request: AskedRequest, response: MissingFileResponse, next: () => void): void {
	const asked = request.originalUrl ?? request.url ?? '/';
	const path = new URL(asked, 'http://localhost').pathname;
	const isMissingFile = FILE_PATH.test(path) && path !== APP_PAGE;

	if (!isMissingFile) {
		next();

		return;
	}

	response.statusCode = NOT_FOUND;
	response.end();
}
