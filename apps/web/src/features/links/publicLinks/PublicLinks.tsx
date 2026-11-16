import { useQuery } from '@tanstack/react-query';
import type { TFunction } from 'i18next';
import { LockKeyhole } from 'lucide-react';
import { useState, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';

import { EXPIRING_SOON_DAYS, type ActiveLinks, type ShareLinkId } from '@archeion/shared';

import { activeLinksQuery, revokePublicLink } from '@/api/links/activeLinksApi';
import { extendShareLink } from '@/api/links/sharesApi';
import { QUERY_KEYS } from '@/api/queryKeys';
import { queryStateOf } from '@/api/queryState';
import { useApiMutation } from '@/api/useApiMutation';
import { useToast } from '@/components/toast/toastContext';
import InlineStatus from '@/components/ui/feedback/InlineStatus';
import ConfirmDialog from '@/components/ui/overlays/confirmDialog/ConfirmDialog';
import {
	collectionRoute,
	folderRoute,
	ICON_SIZE,
	PUBLIC_LINK_KIND,
	ROUTES,
	SHARE_LINK_EXTENSION_SECONDS,
	STATUS,
	type PublicLinkRef,
} from '@/constants/archeion';
import { useNow } from '@/hooks/useNow';
import { assertUnreachable } from '@/lib/assertUnreachable';
import { dateTimeFormat, localeOf } from '@/lib/locale';

import styles from './PublicLinks.module.css';

// One working link as the page shows it, whatever its kind.
type PublicLinkRow = {
	readonly ref: PublicLinkRef;
	readonly name: string;
	readonly to: string | null;
	readonly expiresAt: string;
	readonly hasPassword: boolean;
	readonly usage: string;
};

type LinkGroup = {
	readonly key: string;
	readonly heading: string;
	readonly rows: ReadonlyArray<PublicLinkRow>;
};

type PublicLinkItemProps = {
	readonly row: PublicLinkRow;
	readonly expiry: string;
	readonly canExtend: boolean;
	readonly onExtend: (row: PublicLinkRow) => void;
	readonly onRevoke: (row: PublicLinkRow) => void;
};

const DAY_MS = 86_400_000;

/**
 * What is public right now, every kind together: files by link, folders to look through, requests
 * for files into a folder, albums. A file's link that ends soon gets more time here, at the same address; any of them ends
 * here. Nothing shows while nothing is public.
 */
export default function PublicLinks(): ReactElement | null {
	const { t, i18n } = useTranslation();
	const { showToast } = useToast();
	const now = useNow();
	const links = queryStateOf(useQuery(activeLinksQuery));
	const [revoking, setRevoking] = useState<PublicLinkRow | null>(null);
	const extension = useApiMutation({ call: extendOne, invalidates: [QUERY_KEYS.activeLinks, QUERY_KEYS.shared], failureDisplay: 'toast' });
	const revocation = useApiMutation({ call: revokePublicLink, invalidates: [], invalidatesEitherWay: [QUERY_KEYS.shared], failureDisplay: 'toast' });
	const dateFormat = dateTimeFormat(localeOf(i18n), { dateStyle: 'short', timeStyle: 'short' });

	function formatExpiry(row: PublicLinkRow): string {
		return dateFormat.format(new Date(row.expiresAt));
	}

	function isEndingSoon(row: PublicLinkRow): boolean {
		return Date.parse(row.expiresAt) - now.getTime() <= EXPIRING_SOON_DAYS * DAY_MS;
	}

	async function extend(row: PublicLinkRow): Promise<void> {
		// Only a file's link is extended; the button shows on no other kind.
		if (row.ref.kind !== PUBLIC_LINK_KIND.share) {
			return;
		}

		const result = await extension.run(row.ref.id);

		if (result.ok) {
			showToast({
				tone: 'success',
				message: t('sharedView.links.extended', { name: row.name, date: dateFormat.format(new Date(result.data.expiresAt)) }),
			});
		}
	}

	async function revoke(): Promise<void> {
		if (revoking === null) {
			return;
		}

		const result = await revocation.run(revoking.ref);

		setRevoking(null);

		if (result.ok) {
			showToast({ tone: 'success', message: t('shares.toasts.revoked') });
		}
	}

	if (links.status === STATUS.failed) {
		return <InlineStatus state={links} />;
	}

	if (links.status !== STATUS.ready) {
		return null;
	}

	const groups = groupsOf(links.data, t).filter((group) => group.rows.length > 0);

	if (groups.length === 0) {
		return null;
	}

	return (
		<section className={styles.publicLinks} aria-labelledby="public-links-heading">
			<h2 id="public-links-heading">{t('sharedView.links.heading')}</h2>
			<p className="muted">{t('sharedView.links.intro')}</p>
			{groups.map((group) => (
				<section key={group.key} className={styles.publicLinksGroup} aria-label={group.heading}>
					<h3>{group.heading}</h3>
					<ul className={styles.publicLinksList}>
						{group.rows.map((row) => (
							<PublicLinkItem
								key={row.ref.id}
								row={row}
								expiry={formatExpiry(row)}
								canExtend={row.ref.kind === PUBLIC_LINK_KIND.share && isEndingSoon(row)}
								onExtend={extend}
								onRevoke={setRevoking}
							/>
						))}
					</ul>
				</section>
			))}
			{revoking !== null && (
				<ConfirmDialog
					title={t('shares.revokeConfirm.title')}
					confirmLabel={t('shares.revokeConfirm.confirm')}
					onConfirm={revoke}
					onClose={() => setRevoking(null)}
				>
					<p>{revokeTextOf(revoking, formatExpiry(revoking), t)}</p>
				</ConfirmDialog>
			)}
		</section>
	);
}

function PublicLinkItem({ row, expiry, canExtend, onExtend, onRevoke }: PublicLinkItemProps): ReactElement {
	const { t } = useTranslation();

	return (
		<li className={styles.publicLink}>
			<span className={styles.publicLinkText}>
				{row.to === null ? <span className={styles.publicLinkName}>{row.name}</span> : <Link to={row.to}>{row.name}</Link>}
				<span className={styles.publicLinkMeta}>
					<span>{t('shares.dialog.expires', { date: expiry })}</span>
					<span>{row.usage}</span>
					{row.hasPassword && (
						<span className={styles.publicLinkTag}>
							<LockKeyhole size={ICON_SIZE.xs} aria-hidden="true" />
							{t('shares.dialog.withPassword')}
						</span>
					)}
				</span>
			</span>
			<span className={styles.publicLinkActions}>
				{canExtend && (
					<button
						type="button"
						className="button button-secondary"
						aria-label={t('sharedView.links.extendLabel', { name: row.name })}
						onClick={() => onExtend(row)}
					>
						{t('sharedView.links.extend')}
					</button>
				)}
				<button
					type="button"
					className="button button-quiet"
					aria-label={t('sharedView.links.revokeLabel', { name: row.name })}
					onClick={() => onRevoke(row)}
				>
					{t('shares.dialog.revoke')}
				</button>
			</span>
		</li>
	);
}

function extendOne(linkId: ShareLinkId): ReturnType<typeof extendShareLink> {
	return extendShareLink(linkId, SHARE_LINK_EXTENSION_SECONDS);
}

function groupsOf(links: ActiveLinks, t: TFunction): ReadonlyArray<LinkGroup> {
	const shares = links.shares.map((link): PublicLinkRow => ({
		ref: { kind: PUBLIC_LINK_KIND.share, id: link.id },
		name: link.file.name,
		to: null,
		expiresAt: link.expiresAt,
		hasPassword: link.hasPassword,
		usage: shareUsageOf(link.accessCount, link.maxAccesses, t),
	}));
	const uploadLinks = links.uploadLinks.map((link): PublicLinkRow => ({
		ref: { kind: PUBLIC_LINK_KIND.uploadLink, id: link.id },
		name: link.folder.isRoot ? t('folders.rootName') : link.folder.name,
		to: link.folder.isRoot ? ROUTES.home : folderRoute(link.folder.id),
		expiresAt: link.expiresAt,
		hasPassword: link.hasPassword,
		usage: t('uploadLinks.dialog.received', { count: link.filesReceived, limit: link.maxFiles }),
	}));
	const folderLinks = links.folderLinks.map((link): PublicLinkRow => ({
		ref: { kind: PUBLIC_LINK_KIND.folderLink, id: link.id },
		name: link.folder.name,
		to: folderRoute(link.folder.id),
		expiresAt: link.expiresAt,
		hasPassword: link.hasPassword,
		usage: t('folderLinks.dialog.opened', { count: link.accessCount }),
	}));
	const albums = links.albums.map((link): PublicLinkRow => ({
		ref: { kind: PUBLIC_LINK_KIND.album, id: link.id },
		name: link.collection.name,
		to: collectionRoute(link.collection.id),
		expiresAt: link.expiresAt,
		hasPassword: link.hasPassword,
		usage: t('albums.dialog.opened', { count: link.accessCount }),
	}));

	return [
		{ key: PUBLIC_LINK_KIND.share, heading: t('sharedView.links.groups.shares'), rows: shares },
		{ key: PUBLIC_LINK_KIND.folderLink, heading: t('sharedView.links.groups.folderLinks'), rows: folderLinks },
		{ key: PUBLIC_LINK_KIND.uploadLink, heading: t('sharedView.links.groups.uploadLinks'), rows: uploadLinks },
		{ key: PUBLIC_LINK_KIND.album, heading: t('sharedView.links.groups.albums'), rows: albums },
	];
}

function shareUsageOf(accessCount: number, maxAccesses: number | null, t: TFunction): string {
	if (maxAccesses === null) {
		return t('shares.dialog.accesses', { count: accessCount });
	}

	return t('shares.dialog.accessesOf', { count: accessCount, limit: maxAccesses });
}

function revokeTextOf(row: PublicLinkRow, date: string, t: TFunction): string {
	const values = { name: row.name, date };

	switch (row.ref.kind) {
		case PUBLIC_LINK_KIND.share:
			return t('shares.revokeConfirm.text', values);
		case PUBLIC_LINK_KIND.uploadLink:
			return t('uploadLinks.revokeText', values);
		case PUBLIC_LINK_KIND.folderLink:
			return t('folderLinks.revokeText', values);
		case PUBLIC_LINK_KIND.album:
			return t('albums.revokeText', values);
		default:
			return assertUnreachable(row.ref);
	}
}
