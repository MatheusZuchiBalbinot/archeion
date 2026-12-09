import { useQuery } from '@tanstack/react-query';
import type { TFunction } from 'i18next';
import { useId, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import { NODE_KIND, type ContentSummary, type NodeDetails, type NodeDto } from '@archeion/shared';

import { nodeDetailsQuery } from '@/api/drive/viewsApi';
import { queryStateOf } from '@/api/queryState';
import InlineStatus from '@/components/ui/feedback/InlineStatus';
import { STATUS } from '@/constants/archeion';
import detailsStyles from '@/features/details/details.module.css';
import { cameraClockOf } from '@/lib/cameraClock';
import { cx } from '@/lib/cx';
import { formatBytes } from '@/lib/format/formatBytes';
import { dateTimeFormat, localeOf } from '@/lib/format/locale';

import styles from './NodeFacts.module.css';

type NodeFactsProps = {
	readonly node: NodeDto;
};

type FolderFactsProps = {
	readonly details: Extract<NodeDetails, { kind: 'folder' }>;
	readonly locale: string;
};

type FileFactsProps = {
	readonly details: Extract<NodeDetails, { kind: 'file' }>;
	readonly locale: string;
};

export default function NodeFacts({ node }: NodeFactsProps): ReactElement {
	const { t, i18n } = useTranslation();
	const headingId = useId();
	const locale = localeOf(i18n);
	const query = useQuery(nodeDetailsQuery(node.id));
	const state = queryStateOf(query);

	return (
		<section className={detailsStyles.detailsSharing} aria-labelledby={headingId}>
			<h3 id={headingId} className={detailsStyles.detailsSubtitle}>
				{t(node.kind === NODE_KIND.folder ? 'details.facts.folderTitle' : 'details.facts.fileTitle')}
			</h3>
			{state.status !== STATUS.ready && <InlineStatus state={state} />}
			{state.status === STATUS.ready && state.data.kind === NODE_KIND.folder && (
				<FolderFacts details={state.data} locale={locale} />
			)}
			{state.status === STATUS.ready && state.data.kind === NODE_KIND.file && (
				<FileFacts details={state.data} locale={locale} />
			)}
		</section>
	);
}

function FolderFacts({ details, locale }: FolderFactsProps): ReactElement {
	const { t } = useTranslation();

	return (
		<dl className={cx(detailsStyles.detailsList, styles.detailsListPlain)}>
			<dt>{t('details.facts.here')}</dt>
			<dd>{t('details.facts.items', { count: details.childCount })}</dd>
			<dt>{t('details.facts.inside')}</dt>
			<dd>
				{t('details.facts.foldersAndFiles', {
					folders: t('details.facts.folders', { count: details.folderCount }),
					files: t('details.facts.files', { count: details.fileCount }),
				})}
			</dd>
			<dt>{t('details.facts.totalSize')}</dt>
			<dd>{formatBytes(details.totalBytes, locale)}</dd>
		</dl>
	);
}

function FileFacts({ details, locale }: FileFactsProps): ReactElement {
	const { t } = useTranslation();
	const { content } = details;
	const dateFormat = dateTimeFormat(locale, { dateStyle: 'long', timeStyle: 'short' });
	const takenAt = content.status === STATUS.ready ? content.takenAt : null;
	const excerpt = content.status === STATUS.ready ? content.excerpt : '';

	return (
		<>
			<dl className={cx(detailsStyles.detailsList, styles.detailsListPlain)}>
				<dt>{t('details.facts.format')}</dt>
				<dd className={styles.detailsMono}>{details.contentType}</dd>
				<dt>{t('details.facts.content')}</dt>
				<dd>{describeContent(content, t)}</dd>
				{takenAt !== null && (
					<>
						<dt>{t('details.facts.takenAt')}</dt>
						<dd>{dateFormat.format(cameraClockOf(takenAt))}</dd>
					</>
				)}
			</dl>
			{excerpt !== '' && (
				<blockquote className={styles.detailsExcerpt} aria-label={t('details.facts.excerpt')}>
					{excerpt}
				</blockquote>
			)}
		</>
	);
}

function describeContent(content: ContentSummary, t: TFunction): string {
	if (content.status === STATUS.unread) {
		return t('details.facts.unread');
	}

	if (content.status === STATUS.unreadable) {
		return t('details.facts.unreadable');
	}

	const parts = [
		content.pageCount === null ? null : t('details.facts.pages', { count: content.pageCount }),
		content.slideCount === null ? null : t('details.facts.slides', { count: content.slideCount }),
		content.wordCount === 0 ? null : t('details.facts.words', { count: content.wordCount }),
	].filter((part) => part !== null);

	return parts.length === 0 ? t('details.facts.noText') : parts.join(' · ');
}
