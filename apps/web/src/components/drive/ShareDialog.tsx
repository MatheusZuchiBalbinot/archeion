import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Copy, Link2 } from 'lucide-react';
import { useId, useState, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import type { FileDto, ShareLinkDto } from '@archeion/shared';

import { QUERY_KEYS } from '@/api/queryKeys';
import { createShareLink, listShareLinks, revokeShareLink } from '@/api/sharesApi';
import { shareRoute } from '@/app/routes';
import { useToast } from '@/components/toast/toastContext';
import ConfirmDialog from '@/components/ui/ConfirmDialog';
import Dialog from '@/components/ui/Dialog';
import Select, { type SelectOption } from '@/components/ui/Select';

type ExpiryKey = (typeof EXPIRY_KEYS)[number];

type ShareDialogProps = {
	readonly file: FileDto;
	readonly onClose: () => void;
};

const SECONDS_PER_HOUR = 3600;
const SECONDS_PER_DAY = 24 * SECONDS_PER_HOUR;
// Every link expires (PLAN.md, seção 2): the person picks when, from these.
const EXPIRY_KEYS = ['hour', 'day', 'week', 'month'] as const;
const EXPIRY_SECONDS: Readonly<Record<ExpiryKey, number>> = {
	hour: SECONDS_PER_HOUR,
	day: SECONDS_PER_DAY,
	week: 7 * SECONDS_PER_DAY,
	month: 30 * SECONDS_PER_DAY,
};
const DEFAULT_EXPIRY: ExpiryKey = 'week';
const ICON_SIZE = 16;

/**
 * Makes links to one file and lists the active ones, each revocable. A new link is shown only
 * once: the API keeps its hash, not the link itself.
 */
export default function ShareDialog({ file, onClose }: ShareDialogProps): ReactElement {
	const { t, i18n } = useTranslation();
	const { showToast } = useToast();
	const queryClient = useQueryClient();
	const expiryLabelId = useId();
	const linkFieldId = useId();
	const [expiry, setExpiry] = useState<ExpiryKey>(DEFAULT_EXPIRY);
	const [createdUrl, setCreatedUrl] = useState<string | null>(null);
	// The link a person asked to revoke, until they confirm or change their mind.
	const [revoking, setRevoking] = useState<ShareLinkDto | null>(null);
	const links = useQuery({ queryKey: QUERY_KEYS.shareLinks(file.id), queryFn: () => listShareLinks(file.id) });
	const activeLinks = links.data?.ok === true ? links.data.data.items : [];
	const expiryOptions: ReadonlyArray<SelectOption<ExpiryKey>> = EXPIRY_KEYS.map((key) => ({ value: key, label: t(`shares.dialog.expiry.${key}`) }));
	const dateFormat = new Intl.DateTimeFormat(i18n.resolvedLanguage ?? i18n.language, { dateStyle: 'short', timeStyle: 'short' });

	async function refreshLinks(): Promise<void> {
		// The Shared view lists the files with an active link, so it changes with them.
		await Promise.all([
			queryClient.invalidateQueries({ queryKey: QUERY_KEYS.shareLinks(file.id) }),
			queryClient.invalidateQueries({ queryKey: QUERY_KEYS.shared }),
		]);
	}

	async function create(): Promise<void> {
		const result = await createShareLink(file.id, EXPIRY_SECONDS[expiry]);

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

		setRevoking(null);
		showToast(result.ok ? { tone: 'success', message: t('shares.toasts.revoked') } : { tone: 'error', message: t('folders.errors.generic') });
		await refreshLinks();
	}

	function formatExpiry(link: ShareLinkDto): string {
		return dateFormat.format(new Date(link.expiresAt));
	}

	return (
		<>
			<Dialog title={t('shares.dialog.title', { name: file.name })} onClose={onClose}>
				<div className="field">
					<span id={expiryLabelId} className="field-label">
						{t('shares.dialog.expiryLabel')}
					</span>
					<div className="field-row">
						<Select labelId={expiryLabelId} value={expiry} options={expiryOptions} onChange={setExpiry} />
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
