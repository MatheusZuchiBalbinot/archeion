import { Files } from 'lucide-react';
import { useId, useState, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import { NODE_KIND, type NodeDto } from '@archeion/shared';

import { ICON_SIZE } from '@/constants/archeion';
import detailsStyles from '@/features/details/details.module.css';
import NodeIcon from '@/features/items/NodeIcon';
import { cx } from '@/lib/cx';
import { formatBytes } from '@/lib/format/formatBytes';
import { dateTimeFormat, localeOf } from '@/lib/format/locale';

import { summarizeSelection } from '../domain/selectionSummary/selectionSummary';
import styles from './SelectionDetails.module.css';

type SelectionDetailsProps = {
	readonly nodes: ReadonlyArray<NodeDto>;
};

// The names listed until the person asks for all: enough to recognize the selection without a long column.
const LISTED_NAMES = 8;

export default function SelectionDetails({ nodes }: SelectionDetailsProps): ReactElement {
	const { t, i18n } = useTranslation();
	const locale = localeOf(i18n);
	const dateFormat = dateTimeFormat(locale, { dateStyle: 'long', timeStyle: 'short' });
	const listId = useId();
	const [isShowingAll, setIsShowingAll] = useState(false);
	const summary = summarizeSelection(nodes);
	const kinds = [
		summary.files > 0 ? t('details.selection.files', { count: summary.files }) : null,
		summary.folders > 0 ? t('details.selection.folders', { count: summary.folders }) : null,
	].filter((part) => part !== null);
	const listed = isShowingAll ? nodes : nodes.slice(0, LISTED_NAMES);
	const foldedCount = nodes.length - LISTED_NAMES;

	return (
		<>
			<div className={cx(detailsStyles.detailsPreview, styles.detailsPreviewSelection)} aria-hidden="true">
				<Files size={ICON_SIZE.jumbo} />
			</div>
			<h3 className={detailsStyles.detailsName}>{t('bulk.selected', { count: nodes.length })}</h3>
			<p className={detailsStyles.detailsKind}>{kinds.join(' · ')}</p>
			<dl className={detailsStyles.detailsList}>
				<dt>{t('details.selection.size')}</dt>
				<dd>{formatBytes(summary.fileBytes, locale)}</dd>
				{summary.categories.length > 0 && (
					<>
						<dt>{t('details.selection.kinds')}</dt>
						<dd>
							{summary.categories
								.map((entry) =>
									t('details.selection.kindCount', {
										kind: t(`storage.categories.${entry.category}`),
										count: entry.count,
									}),
								)
								.join(', ')}
						</dd>
					</>
				)}
				{summary.lastModified !== null && (
					<>
						<dt>{t('details.selection.lastModified')}</dt>
						<dd>{dateFormat.format(summary.lastModified)}</dd>
					</>
				)}
				<dt>{t('details.starred')}</dt>
				<dd>{t('details.selection.starredCount', { count: summary.starred, total: nodes.length })}</dd>
			</dl>
			{summary.folders > 0 && <p className={detailsStyles.detailsHint}>{t('details.selection.foldersNotCounted')}</p>}
			<ul id={listId} className={styles.detailsSelectionList}>
				{listed.map((node) => (
					<li key={node.id}>
						<NodeIcon
							kind={node.kind}
							name={node.name}
							size={ICON_SIZE.md}
							color={node.kind === NODE_KIND.folder ? node.color : null}
						/>
						<span>{node.name}</span>
					</li>
				))}
			</ul>
			{foldedCount > 0 && (
				<button
					type="button"
					className={cx('button button-quiet button-small', styles.detailsSelectionToggle)}
					aria-expanded={isShowingAll}
					aria-controls={listId}
					onClick={() => setIsShowingAll(!isShowingAll)}
				>
					{isShowingAll ? t('details.selection.showLess') : t('details.selection.showMore', { count: foldedCount })}
				</button>
			)}
		</>
	);
}
