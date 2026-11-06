import type { QueryKey } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import type { ApiResult } from '@/api/client';
import { describeApiError } from '@/api/describeApiError';
import { useApiMutation } from '@/api/useApiMutation';
import { useToast } from '@/components/toast/toastContext';
import { API_ERROR_CODE } from '@/constants/archeion';

export type LinkLifecycleOptions<TLink extends RevocableLink, TRequest> = {
	readonly create: (request: TRequest) => Promise<ApiResult<{ readonly token: string }>>;
	readonly revoke: (linkId: TLink['id']) => Promise<ApiResult<null>>;
	readonly invalidates: ReadonlyArray<QueryKey>;
	readonly routeOf: (token: string) => string;
	// The words for reaching the most links the item may have, which differ by kind of link.
	readonly limitReachedText: string;
};

export type LinkLifecycle<TLink extends RevocableLink, TRequest> = {
	readonly createdUrl: string | null;
	// The link a person asked to revoke, until they confirm or change their mind.
	readonly revoking: TLink | null;
	readonly create: (request: TRequest) => Promise<void>;
	readonly askToRevoke: (link: TLink | null) => void;
	// Revokes the link asked about.
	readonly revoke: () => Promise<void>;
};

type RevocableLink = { readonly id: string };

/**
 * Creating a link and revoking one, the same for a shared file, an upload link and an album: the
 * token shows once, as the full address, and the list is fetched again either way.
 */
export function useLinkLifecycle<TLink extends RevocableLink, TRequest>(
	options: LinkLifecycleOptions<TLink, TRequest>,
): LinkLifecycle<TLink, TRequest> {
	const { t } = useTranslation();
	const { showToast } = useToast();
	const [createdUrl, setCreatedUrl] = useState<string | null>(null);
	const [revoking, setRevoking] = useState<TLink | null>(null);
	const creating = useApiMutation({ call: options.create, invalidates: options.invalidates, failureDisplay: 'inline' });
	const revocation = useApiMutation({ call: options.revoke, invalidates: [], invalidatesEitherWay: options.invalidates, failureDisplay: 'toast' });

	async function create(request: TRequest): Promise<void> {
		const result = await creating.run(request);

		if (!result.ok) {
			const message = result.error === API_ERROR_CODE.link_limit_reached ? options.limitReachedText : describeApiError(result.error, t);

			showToast({ tone: 'error', message });

			return;
		}

		setCreatedUrl(`${window.location.origin}${options.routeOf(result.data.token)}`);
	}

	async function revoke(): Promise<void> {
		if (revoking === null) {
			return;
		}

		const result = await revocation.run(revoking.id);

		setRevoking(null);

		if (result.ok) {
			showToast({ tone: 'success', message: t('shares.toasts.revoked') });
		}
	}

	return { createdUrl, revoking, create, askToRevoke: setRevoking, revoke };
}
