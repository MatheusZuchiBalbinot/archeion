import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';

import { shareTokenSchema, type AlbumAccess, type PublicAlbum } from '@archeion/shared';

import type { ApiResult } from '@/api/client';
import { openPublicAlbum, publicAlbumQuery } from '@/api/links/albumsApi';
import { QUERY_KEYS } from '@/api/queryKeys';
import { API_ERROR_CODE, STATUS } from '@/constants/archeion';

import { renewalDelay } from '../../domain/albumRenewal/albumRenewal';

// What the page shows: a link that expired, was revoked or never existed reads the same, unavailable.
export type AlbumOpeningState =
	| { status: 'loading' }
	| { status: 'unavailable' }
	| { status: 'password'; isWrong: boolean; submit: (password: string) => void }
	| { status: 'open'; access: AlbumAccess };

export type AlbumOpening = {
	// For the tab's title: known once the link is described, or, behind a password, once it opens.
	readonly name: string | null;
	readonly state: AlbumOpeningState;
};

type StateInput = {
	// A well-formed token whose description did not fail to arrive, after its tries.
	readonly isDescribable: boolean;
	readonly described: ApiResult<PublicAlbum> | undefined;
	readonly opened: ApiResult<AlbumAccess> | undefined;
	readonly isOpening: boolean;
	readonly submit: (password: string) => void;
};

// Asked once a password is given (or right away when none is asked). Each try counts, so a second
// password after a wrong one is a new request.
type Opening = { status: 'waiting' } | { status: 'open'; password: string | null; attempt: number };

/**
 * An album's link from description to opening: the description first, then its password when it
 * asks for one, then the opening, counted once per visit.
 */
export function useAlbumOpening(token: string): AlbumOpening {
	const isWellFormed = shareTokenSchema.safeParse(token).success;
	const [opening, setOpening] = useState<Opening>({ status: 'waiting' });
	const described = useQuery({ ...publicAlbumQuery(token), enabled: isWellFormed });
	const album = described.data?.ok === true ? described.data.data : null;
	const password = opening.status === STATUS.open ? opening.password : null;
	const attempt = opening.status === STATUS.open ? opening.attempt : 0;
	const isOpenRequested = album !== null && (!album.requiresPassword || opening.status === STATUS.open);
	// Opened once a visit, then asked again only before its signed links run out: the API counts that
	// as the same opening.
	const openQuery = {
		queryKey: QUERY_KEYS.publicAlbumOpening(token, attempt),
		queryFn: () => openPublicAlbum(token, password),
		enabled: isOpenRequested,
		staleTime: Infinity,
		refetchInterval: renewalDelayOf,
		refetchIntervalInBackground: true,
	};
	const opened = useQuery(openQuery);
	const name = nameOf(album, opened.data);

	function submit(given: string): void {
		setOpening({ status: 'open', password: given, attempt: attempt + 1 });
	}

	const stateInput: StateInput = {
		isDescribable: isWellFormed && !described.isError,
		described: described.data,
		opened: opened.data,
		isOpening: opened.isFetching,
		submit,
	};

	return { name, state: stateOf(stateInput) };
}

function stateOf({ isDescribable, described, opened, isOpening, submit }: StateInput): AlbumOpeningState {
	const isWrongPassword = opened?.ok === false && opened.error === API_ERROR_CODE.share_password_invalid;
	const hasFailed = !isDescribable || described?.ok === false || (opened?.ok === false && !isWrongPassword);

	if (hasFailed) {
		return { status: 'unavailable' };
	}

	if (opened?.ok === true) {
		return { status: 'open', access: opened.data };
	}

	const isAskingPassword = described?.ok === true && described.data.requiresPassword && !isOpening;

	if (!isAskingPassword) {
		return { status: 'loading' };
	}

	return { status: 'password', isWrong: isWrongPassword, submit };
}

// Behind a password the description leaves the name out; the opening tells it.
function nameOf(album: PublicAlbum | null, opened: ApiResult<AlbumAccess> | undefined): string | null {
	if (opened?.ok === true) {
		return opened.data.name;
	}

	if (album === null || album.requiresPassword) {
		return null;
	}

	return album.name;
}

function renewalDelayOf(query: { readonly state: { readonly data?: ApiResult<AlbumAccess> } }): number | false {
	const result = query.state.data;

	if (result?.ok !== true) {
		return false;
	}

	return renewalDelay(new Date(result.data.expiresAt), new Date());
}
