import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Copy, LockKeyhole } from 'lucide-react';
import { useId, useState, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import type { CreateShareLinkRequest, FileDto, ShareLinkDto } from '@archeion/shared';

import { describeApiError } from '@/api/describeApiError';
import { QUERY_KEYS } from '@/api/queryKeys';
import { queryStateOf } from '@/api/queryState';
import { createShareLink, listShareLinks, revokeShareLink } from '@/api/sharesApi';
import { shareRoute } from '@/app/routes';
import { useToast } from '@/components/toast/toastContext';
import ConfirmDialog from '@/components/ui/ConfirmDialog';
import Dialog from '@/components/ui/Dialog';
import InlineStatus from '@/components/ui/InlineStatus';
import { useNow } from '@/hooks/useNow';
import { formatRelativeDate } from '@/lib/formatRelativeDate';

import LinkForm, { type LinkFormValues, type LinkLimitChoice } from './LinkForm';
import LinkQrCode from './LinkQrCode';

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
const ICON_SIZE = 16;
const STATUS_ICON_SIZE = 13;

/**
 * Makes links to one file and lists the active ones, each revocable. A new link is shown only
 * once: the API keeps its hash, not the link itself.
 */
export default function ShareDialog({ file, onClose }: ShareDialogProps): ReactElement {
	const { t, i18n } = useTranslation();
	const { showToast } = useToast();
	const queryClient = useQueryClient();
	const linkFieldId = useId();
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

		setCreatedUrl(`${window.location.origin}${shareRoute(result.data.token)}`);
		await refreshLinks();
	}

	async function copy(url: string): Promise<void> {
		try {
			await navigator.clipboard.writeText(url);
			showToast({ tone: 'success', message: t('shares.toasts.copied') });
		} catch {
			// Clipboard access can be refused; the link is still selectable in the field.
			showToast({ tone: 'error', message: t('shares.errors.copyFailed') });
		}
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
				{createdUrl !== null && (
					<div className="field" role="status">
						<label htmlFor={linkFieldId}>{t('shares.dialog.newLinkLabel')}</label>
						<div className="field-row">
							<input id={linkFieldId} type="text" readOnly value={createdUrl} onFocus={(event) => event.target.select()} />
							<button type="button" className="button button-secondary" onClick={() => void copy(createdUrl)}>
								<Copy size={ICON_SIZE} aria-hidden="true" />
								{t('shares.dialog.copy')}
							</button>
						</div>
						<p className="field-hint notice">{t('shares.dialog.shownOnce')}</p>
						<LinkQrCode url={createdUrl} name={file.name} />
					</div>
				)}
				<h3>{t('shares.dialog.activeHeading')}</h3>
				{linkState.status !== 'ready' && <InlineStatus state={linkState} />}
				{linkState.status === 'ready' && linkState.data.items.length === 0 && <p className="muted">{t('shares.dialog.none')}</p>}
				{linkState.status === 'ready' && linkState.data.items.length > 0 && (
					<ul className="dialog-list">
						{linkState.data.items.map((link) => (
							<li key={link.id}>
								<span className="share-link-text">
									<span>{t('shares.dialog.expires', { date: formatExpiry(link) })}</span>
									<LinkStatus link={link} now={now} />
								</span>
								<button
									type="button"
									className="button button-quiet"
									aria-label={t('shares.dialog.revokeLabel', { date: formatExpiry(link) })}
									onClick={() => setRevoking(link)}
								>
									{t('shares.dialog.revoke')}
								</button>
							</li>
						))}
					</ul>
				)}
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

// How a link is used: whether it asks a password, how many accesses it gave (of how many), and when.
function LinkStatus({ link, now }: LinkStatusProps): ReactElement {
	const { t, i18n } = useTranslation();
	const locale = i18n.resolvedLanguage ?? i18n.language;
	const accesses =
		link.maxAccesses === null
			? t('shares.dialog.accesses', { count: link.accessCount })
			: t('shares.dialog.accessesOf', { count: link.accessCount, limit: link.maxAccesses });
	const lastAccess = link.lastAccessedAt === null ? null : formatRelativeDate(new Date(link.lastAccessedAt), now, locale);

	return (
		<span className="share-link-status">
			{link.hasPassword && (
				<span className="share-link-tag">
					<LockKeyhole size={STATUS_ICON_SIZE} aria-hidden="true" />
					{t('shares.dialog.withPassword')}
				</span>
			)}
			<span>{accesses}</span>
			{lastAccess !== null && <span>{t('shares.dialog.lastAccess', { when: lastAccess })}</span>}
		</span>
	);
}
