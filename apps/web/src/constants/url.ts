// With the colon, as `URL.protocol` spells it.
export const PROTOCOL = { http: 'http:', https: 'https:' } as const;

declare global {
	interface ImportMetaEnv {
		// The storage locally, the files' CloudFront in production. Public by nature: every signed link names it.
		readonly VITE_FILES_ORIGIN: string;
	}
}

export const FILES_ORIGIN: string = import.meta.env.VITE_FILES_ORIGIN;
