// What a public link's page gets before the password: that it asks for one, and nothing else.
export type LockedLinkView = { readonly requiresPassword: true };

export type UnlockedLinkView<TDetails> = TDetails & { readonly requiresPassword: false };

/**
 * Behind a password, only that there is one: a name can be the secret itself. The details are read only when they show.
 */
export function publicLinkView<TDetails extends object>(
	isLocked: boolean,
	detailsOf: () => TDetails,
): LockedLinkView | UnlockedLinkView<TDetails> {
	if (isLocked) {
		return { requiresPassword: true };
	}

	return { ...detailsOf(), requiresPassword: false };
}
