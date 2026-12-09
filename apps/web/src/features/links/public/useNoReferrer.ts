import { useEffect } from 'react';

/**
 * The token is in this page's URL, and the download goes to another origin. Production also sets the header for /s/*,
 * /u/* and /f/*.
 */
export function useNoReferrer(): void {
	useEffect(() => {
		const meta = document.createElement('meta');

		meta.name = 'referrer';
		meta.content = 'no-referrer';
		document.head.append(meta);

		return () => meta.remove();
	}, []);
}
