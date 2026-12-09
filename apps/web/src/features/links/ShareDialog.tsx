import { useQuery } from '@tanstack/react-query';
import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import type { CreateShareLinkRequest, FileDto, ShareLinkDto } from '@archeion/shared';

import { createShareLink, revokeShareLink, shareLinksQuery } from '@/api/links/sharesApi';
import { QUERY_KEYS } from '@/api/queryKeys';
import { queryStateOf } from '@/api/queryState';
import { sharedFileRoute } from '@/constants/archeion';
import { useNow } from '@/hooks/useNow';
import { formatRelativeDate } from '@/lib/format/formatRelativeDate';
import { localeOf } from '@/lib/format/locale';

import type { LinkFormValues, LinkLimitChoice } from './linkForm/LinkForm';
import LinkDialog from './LinkDialog';
import type { LinkLifecycleOptions } from './useLinkLifecycle';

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
	const { t } = useTranslation();
	const now = useNow();
	const links = useQuery(shareLinksQuery(file.id));
	const lifecycle: LinkLifecycleOptions<ShareLinkDto, CreateShareLinkRequest> = {
		create: (request) => createShareLink(file.id, request),
		revoke: revokeShareLink,
		invalidates: [QUERY_KEYS.shareLinks(file.id), QUERY_KEYS.shared],
		routeOf: sharedFileRoute,
		limitReachedText: t('shares.errors.limitReached'),
	};
	const limits: ReadonlyArray<LinkLimitChoice> = ACCESS_LIMITS.map(([key, value]) => ({
		key,
		label: t(`shares.dialog.limit.${key}`),
		value,
	}));

	function requestOf(values: LinkFormValues): CreateShareLinkRequest {
		return { expiresInSeconds: values.expiresInSeconds, password: values.password, maxAccesses: values.limit };
	}

	return (
		<LinkDialog
			title={t('shares.dialog.title', { name: file.name })}
			lead={null}
			itemName={file.name}
			links={queryStateOf(links)}
			lifecycle={lifecycle}
			limitLabel={t('shares.dialog.limitLabel')}
			limits={limits}
			requestOf={requestOf}
			emptyText={t('shares.dialog.none')}
			usageOf={(link) => <LinkStatus link={link} now={now} />}
			revokeTextOf={(expiry) => t('shares.revokeConfirm.text', { name: file.name, date: expiry })}
			onClose={onClose}
		/>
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
	const lastAccess =
		link.lastAccessedAt === null ? null : formatRelativeDate(new Date(link.lastAccessedAt), now, locale);

	return (
		<>
			<span>{accesses}</span>
			{lastAccess !== null && <span>{t('shares.dialog.lastAccess', { when: lastAccess })}</span>}
		</>
	);
}
