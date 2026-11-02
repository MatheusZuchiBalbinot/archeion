import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import type { CreateShareLinkRequest, FileDto, ShareLinkDto } from '@archeion/shared';

import { describeApiError } from '@/api/describeApiError';
import { QUERY_KEYS } from '@/api/queryKeys';
import { queryStateOf } from '@/api/queryState';
import { createShareLink, listShareLinks, revokeShareLink } from '@/api/sharesApi';
import { useToast } from '@/components/toast/toastContext/toastContext';
import ConfirmDialog from '@/components/ui/ConfirmDialog/ConfirmDialog';
import Dialog from '@/components/ui/Dialog/Dialog';
import { sharedFileRoute } from '@/constants/routes';
import { useNow } from '@/hooks/useNow';
import { formatRelativeDate } from '@/lib/formatRelativeDate';

import ActiveLinkList from '../ActiveLinkList/ActiveLinkList';
import CreatedLink from '../CreatedLink/CreatedLink';
import LinkForm, { type LinkFormValues, type LinkLimitChoice } from '../LinkForm/LinkForm';

type ShareDialogProps = {
	readonly file: FileDto;
	readonly onClose: () => void;
};

type LinkStatusProps = {
	readonly link: ShareLinkDto;
	readonly now: Date;
};

// How many times the link may hand out the file; most links need no limit.
const ACCESS_LIMITS = [
	['none', null],
	['one', 1],
	['five', 5],
	['ten', 10],
	['fifty', 50],
] as const;

/**
 * Makes links to one file and lists the active ones, each revocable. A new link is shown only
 * once: the API keeps its hash, not the link itself.
 */
export default function ShareDialog({ file, onClose }: ShareDialogProps): ReactElement {
	const { t, i18n } = useTranslation();
	const { showToast } = useToast();
	const queryClient = useQueryClient();
	const now = useNow();
	const [createdUrl, setCreatedUrl] = useState<string | null>(null);
	// The link a person asked to revoke, until they confirm or change their mind.
	const [revoking, setRevoking] = useState<ShareLinkDto | null>(null);
	const links = useQuery({ queryKey: QUERY_KEYS.shareLinks(file.id), queryFn: () => listShareLinks(file.id) });
	const linkState = queryStateOf(links);
	const dateFormat = new Intl.DateTimeFormat(i18n.resolvedLanguage ?? i18n.language, { dateStyle: 'short', timeStyle: 'short' });
	const limits: ReadonlyArray<LinkLimitChoice> = ACCESS_LIMITS.map(([key, value]) => ({ key, label: t(`shares.dialog.limit.${key}`), value }));

	async function refreshLinks(): Promise<void> {
		// The Shared view lists the files with an active link, so it changes with them.
		await Promise.all([
			queryClient.invalidateQueries({ queryKey: QUERY_KEYS.shareLinks(file.id) }),
			queryClient.invalidateQueries({ queryKey: QUERY_KEYS.shared }),
		]);
	}

	async function create(values: LinkFormValues): Promise<void> {
		const request: CreateShareLinkRequest = { expiresInSeconds: values.expiresInSeconds, password: values.password, maxAccesses: values.limit };
		const result = await createShareLink(file.id, request);

		if (!result.ok) {
			const message = result.error === 'share_link_limit_reached' ? t('shares.errors.limitReached') : describeApiError(result.error, t);

			showToast({ tone: 'error', message });

			return;
		}

		setCreatedUrl(`${window.location.origin}${sharedFileRoute(result.data.token)}`);
		await refreshLinks();
	}

	async function revoke(link: ShareLinkDto): Promise<void> {
		const result = await revokeShareLink(link.id);

		setRevoking(null);
		showToast(result.ok ? { tone: 'success', message: t('shares.toasts.revoked') } : { tone: 'error', message: describeApiError(result.error, t) });
		await refreshLinks();
	}

	function formatExpiry(link: ShareLinkDto): string {
		return dateFormat.format(new Date(link.expiresAt));
	}

	return (
		<>
			<Dialog title={t('shares.dialog.title', { name: file.name })} onClose={onClose}>
				<LinkForm limitLabel={t('shares.dialog.limitLabel')} limits={limits} onCreate={create} />
				{createdUrl !== null && <CreatedLink url={createdUrl} name={file.name} />}
				<ActiveLinkList
					state={linkState}
					emptyText={t('shares.dialog.none')}
					expiryOf={formatExpiry}
					usageOf={(link) => <LinkStatus link={link} now={now} />}
					onRevoke={setRevoking}
				/>
				<div className="dialog-actions">
					<button type="button" className="button button-secondary" onClick={onClose}>
						{t('shares.dialog.close')}
					</button>
				</div>
			</Dialog>
			{revoking !== null && (
				<ConfirmDialog
					title={t('shares.revokeConfirm.title')}
					confirmLabel={t('shares.revokeConfirm.confirm')}
					onConfirm={() => revoke(revoking)}
					onClose={() => setRevoking(null)}
				>
					<p>{t('shares.revokeConfirm.text', { name: file.name, date: formatExpiry(revoking) })}</p>
				</ConfirmDialog>
			)}
		</>
	);
}

// How a link is used: how many accesses it gave (of how many), and when the last was.
function LinkStatus({ link, now }: LinkStatusProps): ReactElement {
	const { t, i18n } = useTranslation();
	const locale = i18n.resolvedLanguage ?? i18n.language;
	const accesses =
		link.maxAccesses === null
			? t('shares.dialog.accesses', { count: link.accessCount })
			: t('shares.dialog.accessesOf', { count: link.accessCount, limit: link.maxAccesses });
	const lastAccess = link.lastAccessedAt === null ? null : formatRelativeDate(new Date(link.lastAccessedAt), now, locale);

	return (
		<>
			<span>{accesses}</span>
			{lastAccess !== null && <span>{t('shares.dialog.lastAccess', { when: lastAccess })}</span>}
		</>
	);
}
