// The headers every page of the web goes out with, in one place: the Vite server (development and
// preview) sends them, the demo's nginx carries the same lines (`securityHeaders.spec.ts` compares
// them), and CloudFront's response headers policy takes them in production.

export type SecurityHeadersInput = {
	// Where signed links point: previews fetch from it and uploads post to it.
	readonly storageOrigin: string;
	// The dev server runs React's refresh preamble inline and talks to the page over a websocket.
	readonly isDevelopment: boolean;
	// HSTS only means something over HTTPS; on plain HTTP the browser ignores it.
	readonly isHttps: boolean;
};

// Where the local stack's storage (RustFS) answers, for development and the demo.
export const LOCAL_STORAGE_ORIGIN = 'http://127.0.0.1:9000';

const HSTS_MAX_AGE_SECONDS = 63_072_000;

/**
 * The content security policy: the app's own code only, no eval, styles inline (React's and the
 * document readers'), images and fonts as data, and the storage for the files themselves. Framed by
 * nobody. The Word reader's sandboxed frame inherits it and adds its own.
 */
export function contentSecurityPolicy(input: SecurityHeadersInput): string {
	const devScripts = input.isDevelopment ? " 'unsafe-inline'" : '';
	const devConnections = input.isDevelopment ? ' ws:' : '';
	const directives = [
		"default-src 'self'",
		`script-src 'self'${devScripts}`,
		"worker-src 'self' blob:",
		"style-src 'self' 'unsafe-inline'",
		`img-src 'self' data: blob: ${input.storageOrigin}`,
		// Videos play from their signed link, straight from the storage.
		`media-src 'self' ${input.storageOrigin}`,
		"font-src 'self' data:",
		`connect-src 'self' ${input.storageOrigin}${devConnections}`,
		"frame-src 'self'",
		"object-src 'none'",
		"base-uri 'none'",
		"form-action 'self'",
		"frame-ancestors 'none'",
	];

	return directives.join('; ');
}

export function securityHeaders(input: SecurityHeadersInput): Readonly<Record<string, string>> {
	const headers: Record<string, string> = {
		'Content-Security-Policy': contentSecurityPolicy(input),
		'X-Content-Type-Options': 'nosniff',
		'Referrer-Policy': 'strict-origin-when-cross-origin',
		'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=(), usb=()',
		'Cross-Origin-Opener-Policy': 'same-origin',
	};

	if (!input.isHttps) {
		return headers;
	}

	return { ...headers, 'Strict-Transport-Security': `max-age=${String(HSTS_MAX_AGE_SECONDS)}; includeSubDomains` };
}
