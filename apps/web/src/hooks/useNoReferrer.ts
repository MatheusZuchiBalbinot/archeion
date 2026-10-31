import { useEffect } from 'react';

/**
 * While the page is open, the browser sends no Referer: the token is in this page's URL, and the
 * download goes to another origin. Production also sets the header for /s/* and /u/* (PLAN.md, Fase 9).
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
