import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router';

import { ACCOUNT_LINK_TOKEN_PARAM } from '@archeion/shared';

/**
 * The token of an account email's link, from the address's fragment (`#token=…`), or null when it
 * has none.
 */
export function readLinkToken(hash: string): string | null {
	const token = new URLSearchParams(hash.replace(/^#/, '')).get(ACCOUNT_LINK_TOKEN_PARAM);

	return token === null || token === '' ? null : token;
}

/**
 * The token of the link that opened this page, read once and then taken off the address: it opens
 * the account until used, and must not stay in the history nor in a screenshot of the bar.
 */
export function useLinkToken(): string | null {
	const location = useLocation();
	const navigate = useNavigate();
	const [token] = useState(() => readLinkToken(location.hash));

	useEffect(() => {
		if (location.hash === '') {
			return;
		}

		void navigate({ pathname: location.pathname, search: location.search }, { replace: true });
	}, [location.hash, location.pathname, location.search, navigate]);

	return token;
}
