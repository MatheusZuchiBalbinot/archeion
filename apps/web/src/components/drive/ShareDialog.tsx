import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Copy, Link2 } from 'lucide-react';
import { useId, useState, type ChangeEvent, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import type { FileDto, ShareLinkDto } from '@archeion/shared';

import { QUERY_KEYS } from '@/api/queryKeys';
import { createShareLink, listShareLinks, revokeShareLink } from '@/api/sharesApi';
import { shareRoute } from '@/app/routes';
import { useToast } from '@/components/toast/toastContext';
import Dialog from '@/components/ui/Dialog';

type ShareDialogProps = {
	readonly file: FileDto;
	readonly onClose: () => void;
};

const SECONDS_PER_HOUR = 3600;
const SECONDS_PER_DAY = 24 * SECONDS_PER_HOUR;
// Every link expires (PLAN.md, seção 2): the person picks when, from these.
const EXPIRY_OPTIONS = [
	{ key: 'hour', seconds: SECONDS_PER_HOUR },
	{ key: 'day', seconds: SECONDS_PER_DAY },
	{ key: 'week', seconds: 7 * SECONDS_PER_DAY },
	{ key: 'month', seconds: 30 * SECONDS_PER_DAY },
] as const;
const DEFAULT_EXPIRY_SECONDS = 7 * SECONDS_PER_DAY;
const ICON_SIZE = 16;

/**
 * Makes links to one file and lists the active ones, each revocable. A new link is shown only
 * once: the API keeps its hash, not the link itself.
 */
export default function ShareDialog({ file, onClose }: ShareDialogProps): ReactElement {
	const { t, i18n } = useTranslation();
	const { showToast } = useToast();
	const queryClient = useQueryClient();
	const expiryId = useId();
	const linkFieldId = useId();
	const [expiresInSeconds, setExpiresInSeconds] = useState<number>(DEFAULT_EXPIRY_SECONDS);
	const [createdUrl, setCreatedUrl] = useState<string | null>(null);
	const links = useQuery({ queryKey: QUERY_KEYS.shareLinks(file.id), queryFn: () => listShareLinks(file.id) });
	const activeLinks = links.data?.ok === true ? links.data.data.items : [];
	const dateFormat = new Intl.DateTimeFormat(i18n.resolvedLanguage ?? i18n.language, { dateStyle: 'short', timeStyle: 'short' });

	function handleExpiryChange(event: ChangeEvent<HTMLSelectElement>): void {
		setExpiresInSeconds(Number(event.target.value));
	}

	async function refreshLinks(): Promise<void> {
		// The Shared view lists the files with an active link, so it changes with them.
		await Promise.all([
			queryClient.invalidateQueries({ queryKey: QUERY_KEYS.shareLinks(file.id) }),
			queryClient.invalidateQueries({ queryKey: QUERY_KEYS.shared }),
		]);
	}

	async function create(): Promise<void> {
		const result = await createShareLink(file.id, expiresInSeconds);

		if (!result.ok) {
			const message = result.error === 'share_link_limit_reached' ? t('shares.errors.limitReached') : t('folders.errors.generic');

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

		showToast(result.ok ? { tone: 'success', message: t('shares.toasts.revoked') } : { tone: 'error', message: t('folders.errors.generic') });
		await refreshLinks();
	}

	return (
		<Dialog title={t('shares.dialog.title', { name: file.name })} onClose={onClose}>
			<div className="field">
				<label htmlFor={expiryId}>{t('shares.dialog.expiryLabel')}</label>
				<div className="field-row">
					<select id={expiryId} value={expiresInSeconds} onChange={handleExpiryChange}>
						{EXPIRY_OPTIONS.map((option) => (
							<option key={option.key} value={option.seconds}>
								{t(`shares.dialog.expiry.${option.key}`)}
							</option>
						))}
					</select>
					<button type="button" className="button" onClick={() => void create()}>
						<Link2 size={ICON_SIZE} aria-hidden="true" />
						{t('shares.dialog.create')}
					</button>
				</div>
			</div>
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
				</div>
			)}
			<h3>{t('shares.dialog.activeHeading')}</h3>
			{activeLinks.length === 0 ? (
				<p className="muted">{t('shares.dialog.none')}</p>
			) : (
				<ul className="dialog-list">
					{activeLinks.map((link) => (
						<li key={link.id}>
							<span className="muted">{t('shares.dialog.expires', { date: dateFormat.format(new Date(link.expiresAt)) })}</span>
							<button
								type="button"
								className="button button-quiet"
								aria-label={t('shares.dialog.revokeLabel', { date: dateFormat.format(new Date(link.expiresAt)) })}
								onClick={() => void revoke(link)}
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
	);
}
