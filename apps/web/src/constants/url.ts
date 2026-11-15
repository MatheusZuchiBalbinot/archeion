// A URL's protocol as `URL.protocol` spells it, with the colon.
export const PROTOCOL = { http: 'http:', https: 'https:' } as const;

declare global {
	interface ImportMetaEnv {
		// Set by the build (`define` in vite.config.ts): the storage locally, the files' CloudFront in
		// production. Public by nature: every signed link names it.
		readonly VITE_FILES_ORIGIN: string;
	}
}

// Where the files' signed links point.
export const FILES_ORIGIN: string = import.meta.env.VITE_FILES_ORIGIN;
