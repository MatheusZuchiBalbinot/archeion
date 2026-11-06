import { useQuery } from '@tanstack/react-query';
import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import type { CreateShareLinkRequest, FileDto, ShareLinkDto } from '@archeion/shared';

import { createShareLink, revokeShareLink, shareLinksQuery } from '@/api/links/sharesApi';
import { QUERY_KEYS } from '@/api/queryKeys';
import { queryStateOf } from '@/api/queryState';
import ConfirmDialog from '@/components/ui/overlays/confirmDialog/ConfirmDialog';
import Dialog from '@/components/ui/overlays/dialog/Dialog';
import { sharedFileRoute } from '@/constants/archeion';
import { useLinkLifecycle, type LinkLifecycleOptions } from '@/features/links/useLinkLifecycle';
import { useNow } from '@/hooks/useNow';
import { formatRelativeDate } from '@/lib/formatRelativeDate';
import { dateTimeFormat, localeOf } from '@/lib/locale';

import ActiveLinkList from './activeLinkList/ActiveLinkList';
import CreatedLink from './createdLink/CreatedLink';
import LinkForm, { type LinkFormValues, type LinkLimitChoice } from './linkForm/LinkForm';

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

export default function ShareDialog({ file, onClose }: ShareDialogProps): ReactElement {
	const { t, i18n } = useTranslation();
	const now = useNow();
	const links = useQuery(shareLinksQuery(file.id));
	const lifecycleOptions: LinkLifecycleOptions<ShareLinkDto, CreateShareLinkRequest> = {
		create: (request) => createShareLink(file.id, request),
		revoke: revokeShareLink,
		invalidates: [QUERY_KEYS.shareLinks(file.id), QUERY_KEYS.shared],
		routeOf: sharedFileRoute,
		limitReachedText: t('shares.errors.limitReached'),
	};
	const lifecycle = useLinkLifecycle(lifecycleOptions);
	const linkState = queryStateOf(links);
	const dateFormat = dateTimeFormat(localeOf(i18n), { dateStyle: 'short', timeStyle: 'short' });
	const limits: ReadonlyArray<LinkLimitChoice> = ACCESS_LIMITS.map(([key, value]) => ({ key, label: t(`shares.dialog.limit.${key}`), value }));

	async function create(values: LinkFormValues): Promise<void> {
		const request: CreateShareLinkRequest = { expiresInSeconds: values.expiresInSeconds, password: values.password, maxAccesses: values.limit };

		await lifecycle.create(request);
	}

	function formatExpiry(link: ShareLinkDto): string {
		return dateFormat.format(new Date(link.expiresAt));
	}

	return (
		<>
			<Dialog title={t('shares.dialog.title', { name: file.name })} onClose={onClose}>
				<LinkForm limitLabel={t('shares.dialog.limitLabel')} limits={limits} onCreate={create} />
				{lifecycle.createdUrl !== null && <CreatedLink url={lifecycle.createdUrl} name={file.name} />}
				<ActiveLinkList
					state={linkState}
					emptyText={t('shares.dialog.none')}
					expiryOf={formatExpiry}
					usageOf={(link) => <LinkStatus link={link} now={now} />}
					onRevoke={lifecycle.askToRevoke}
				/>
				<div className="dialog-actions">
					<button type="button" className="button button-secondary" onClick={onClose}>
						{t('shares.dialog.close')}
					</button>
				</div>
			</Dialog>
			{lifecycle.revoking !== null && (
				<ConfirmDialog
					title={t('shares.revokeConfirm.title')}
					confirmLabel={t('shares.revokeConfirm.confirm')}
					onConfirm={lifecycle.revoke}
					onClose={() => lifecycle.askToRevoke(null)}
				>
					<p>{t('shares.revokeConfirm.text', { name: file.name, date: formatExpiry(lifecycle.revoking) })}</p>
				</ConfirmDialog>
			)}
		</>
	);
}

// How a link is used: how many accesses it gave (of how many), and when the last was.
function LinkStatus({ link, now }: LinkStatusProps): ReactElement {
	const { t, i18n } = useTranslation();
	const locale = localeOf(i18n);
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
