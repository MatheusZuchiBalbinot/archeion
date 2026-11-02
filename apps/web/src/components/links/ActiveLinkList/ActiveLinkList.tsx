import { LockKeyhole } from 'lucide-react';
import type { ReactElement, ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import type { QueryState } from '@/api/queryState';
import InlineStatus from '@/components/ui/InlineStatus/InlineStatus';

// What every kind of link has: a share link, an upload link, an album link.
type ActiveLink = {
	readonly id: string;
	readonly hasPassword: boolean;
};

type ActiveLinkListProps<TLink extends ActiveLink> = {
	readonly state: QueryState<{ readonly items: ReadonlyArray<TLink> }>;
	readonly emptyText: string;
	readonly expiryOf: (link: TLink) => string;
	// What the link has done so far, in the kind's own words (accesses, files received).
	readonly usageOf: (link: TLink) => ReactNode;
	readonly onRevoke: (link: TLink) => void;
};

const TAG_ICON_SIZE = 13;

/**
 * The links still working, each with when it ends, whether it asks a password, what it has done so
 * far, and a way to revoke it.
 */
export default function ActiveLinkList<TLink extends ActiveLink>({
	state,
	emptyText,
	expiryOf,
	usageOf,
	onRevoke,
}: ActiveLinkListProps<TLink>): ReactElement {
	const { t } = useTranslation();

	return (
		<>
			<h3>{t('shares.dialog.activeHeading')}</h3>
			{state.status !== 'ready' && <InlineStatus state={state} />}
			{state.status === 'ready' && state.data.items.length === 0 && <p className="muted">{emptyText}</p>}
			{state.status === 'ready' && state.data.items.length > 0 && (
				<ul className="dialog-list">
					{state.data.items.map((link) => (
						<li key={link.id}>
							<span className="share-link-text">
								<span>{t('shares.dialog.expires', { date: expiryOf(link) })}</span>
								<span className="share-link-status">
									{link.hasPassword && (
										<span className="share-link-tag">
											<LockKeyhole size={TAG_ICON_SIZE} aria-hidden="true" />
											{t('shares.dialog.withPassword')}
										</span>
									)}
									{usageOf(link)}
								</span>
							</span>
							<button
								type="button"
								className="button button-quiet"
								aria-label={t('shares.dialog.revokeLabel', { date: expiryOf(link) })}
								onClick={() => onRevoke(link)}
							>
								{t('shares.dialog.revoke')}
							</button>
						</li>
					))}
				</ul>
			)}
		</>
	);
}
