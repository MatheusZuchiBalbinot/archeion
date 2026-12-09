import { createContext, useContext } from 'react';

import type { MeResponse } from '@archeion/shared';

export const SignedInUserContext = createContext<MeResponse | null>(null);

/** Only for pages under RequireSession, which renders them once the API confirmed the session. */
export function useSignedInUser(): MeResponse {
	const user = useContext(SignedInUserContext);

	if (user === null) {
		throw new Error('useSignedInUser must be used under RequireSession');
	}

	return user;
}
