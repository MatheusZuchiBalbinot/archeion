import { useEffect, useState } from 'react';

import type { ApiResult } from '@/api/client';
import { API_ERROR_CODE, STATUS } from '@/constants/archeion';

import type { LinkPasswordError } from './linkPasswordForm/LinkPasswordForm';

export type LinkUnlockState<T> =
	| { readonly status: 'locked'; readonly error: LinkPasswordError | null; readonly isUnlocking: boolean }
	// The password goes along: every later step of the link asks for it again.
	| { readonly status: 'unlocked'; readonly details: T; readonly password: string }
	// Expired, revoked or used up while the page was open: unavailable, like any other failure of the link.
	| { readonly status: 'gone' };

export type LinkUnlock<T> = {
	readonly state: LinkUnlockState<T>;
	readonly submit: (password: string) => void;
};

/**
 * A public link behind a password, from locked to unlocked: what it holds comes back only for the
 * right password, and its heading takes the focus.
 */
export function useLinkUnlock<T>(unlock: (password: string) => Promise<ApiResult<T>>): LinkUnlock<T> {
	const [state, setState] = useState<LinkUnlockState<T>>({ status: 'locked', error: null, isUnlocking: false });
	const isUnlocked = state.status === STATUS.unlocked;

	// The form that had the focus is gone with the right password: the heading of what the link
	// holds takes it, so the keyboard and a screen reader start from there instead of the page's top.
	useEffect(() => {
		if (!isUnlocked) {
			return;
		}

		document.querySelector<HTMLElement>('main h1')?.focus();
	}, [isUnlocked]);

	async function tryPassword(password: string): Promise<void> {
		setState({ status: 'locked', error: null, isUnlocking: true });

		const result = await unlock(password);

		if (result.ok) {
			setState({ status: 'unlocked', details: result.data, password });

			return;
		}

		setState(stateOfFailure(result.error));
	}

	function submit(password: string): void {
		void tryPassword(password);
	}

	return { state, submit };
}

function stateOfFailure<T>(error: string): LinkUnlockState<T> {
	if (error === API_ERROR_CODE.not_found) {
		return { status: 'gone' };
	}

	const passwordError: LinkPasswordError = error === API_ERROR_CODE.share_password_invalid ? 'wrongPassword' : 'failed';

	return { status: 'locked', error: passwordError, isUnlocking: false };
}
