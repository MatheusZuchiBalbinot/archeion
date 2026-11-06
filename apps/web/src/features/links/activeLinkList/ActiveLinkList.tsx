import { LockKeyhole } from 'lucide-react';
import type { ReactElement, ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import type { QueryState } from '@/api/queryState';
import QueryList from '@/components/ui/feedback/QueryList';
import { ICON_SIZE } from '@/constants/archeion';
import dialogsStyles from '@/styles/modules/dialogs.module.css';

import styles from './ActiveLinkList.module.css';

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
			<QueryList state={state} empty={<p className="muted">{emptyText}</p>}>
				{(links) => (
					<ul className={dialogsStyles.dialogList}>
						{links.map((link) => (
							<li key={link.id}>
								<span className={styles.shareLinkText}>
									<span>{t('shares.dialog.expires', { date: expiryOf(link) })}</span>
									<span className={styles.shareLinkStatus}>
										{link.hasPassword && (
											<span className={styles.shareLinkTag}>
												<LockKeyhole size={ICON_SIZE.xs} aria-hidden="true" />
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
			</QueryList>
		</>
	);
}
