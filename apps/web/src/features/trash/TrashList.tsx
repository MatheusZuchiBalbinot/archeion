import type { TFunction } from 'i18next';
import { Eye, RotateCcw } from 'lucide-react';
import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import { MS_PER_DAY, NODE_KIND, TRASH_RETENTION_DAYS, type TrashEntry } from '@archeion/shared';

import IconButton from '@/components/ui/IconButton';
import { ICON_SIZE } from '@/constants/archeion';
import LocationLink from '@/features/items/LocationLink';
import NodeIcon from '@/features/items/NodeIcon';
import { useNow } from '@/hooks/useNow';
import { cx } from '@/lib/cx';
import { formatBytes } from '@/lib/formatBytes';
import { formatRelativeDate } from '@/lib/formatRelativeDate';
import { dateTimeFormat, localeOf } from '@/lib/locale';
import nodeNameStyles from '@/styles/modules/nodeName.module.css';
import nodeTableStyles from '@/styles/modules/nodeTable.module.css';

import trashStyles from './trash.module.css';

type TrashListProps = {
	readonly entries: ReadonlyArray<TrashEntry>;
	readonly selected: ReadonlySet<string>;
	readonly onToggle: (entry: TrashEntry) => void;
	readonly onRestore: (entry: TrashEntry) => void;
	// A file's look before restoring it or deleting it for good.
	readonly onPreview: (entry: TrashEntry) => void;
};

type TrashRowProps = {
	readonly entry: TrashEntry;
	readonly isSelected: boolean;
	readonly onToggle: (entry: TrashEntry) => void;
	readonly onRestore: (entry: TrashEntry) => void;
	readonly onPreview: (entry: TrashEntry) => void;
	// From the list: one subscription to the language per list, not one per row.
	readonly t: TFunction;
	readonly locale: string;
	readonly now: Date;
	readonly fullDateFormat: Intl.DateTimeFormat;
};

export default function TrashList({ entries, selected, onToggle, onRestore, onPreview }: TrashListProps): ReactElement {
	const { t, i18n } = useTranslation();
	const locale = localeOf(i18n);
	const fullDateFormat = dateTimeFormat(locale, { dateStyle: 'medium' });
	const now = useNow();

	return (
		<table className={nodeTableStyles.nodeTable}>
			<caption className="visually-hidden">{t('trash.heading')}</caption>
			<thead>
				<tr>
					<th scope="col">{t('folders.columns.name')}</th>
					<th scope="col" className={nodeTableStyles.columnLocation}>
						{t('trash.columns.origin')}
					</th>
					<th scope="col" className={nodeTableStyles.columnNumeric}>
						{t('folders.columns.size')}
					</th>
					<th scope="col" className={cx(nodeTableStyles.columnNumeric, trashStyles.dateHeading)}>
						{t('trash.columns.trashedAt')}
					</th>
					<th scope="col" className={cx(nodeTableStyles.columnNumeric, trashStyles.dateHeading)}>
						{t('trash.columns.deletesOn')}
					</th>
					<th scope="col" className={nodeTableStyles.columnActions}>
						<span className="visually-hidden">{t('folders.columns.actions')}</span>
					</th>
				</tr>
			</thead>
			<tbody>
				{entries.map((entry) => (
					<TrashRow
						key={entry.batchId}
						entry={entry}
						isSelected={selected.has(entry.batchId)}
						onToggle={onToggle}
						onRestore={onRestore}
						onPreview={onPreview}
						t={t}
						locale={locale}
						now={now}
						fullDateFormat={fullDateFormat}
					/>
				))}
			</tbody>
		</table>
	);
}

function TrashRow({ entry, isSelected, onToggle, onRestore, onPreview, t, locale, now, fullDateFormat }: TrashRowProps): ReactElement {
	const { node } = entry;
	// A folder's too: what it holds in the trash, everything inside counted.
	const size = formatBytes(entry.sizeBytes, locale);
	const trashedDate = new Date(entry.trashedAt);
	const trashedAt = formatRelativeDate(trashedDate, now, locale);
	const deletesOn = new Date(trashedDate.getTime() + TRASH_RETENTION_DAYS * MS_PER_DAY);

	return (
		<tr>
			<th scope="row">
				<label className={nodeNameStyles.nodeName}>
					<input type="checkbox" checked={isSelected} onChange={() => onToggle(entry)} />
					<NodeIcon kind={node.kind} name={node.name} color={node.kind === NODE_KIND.folder ? node.color : null} />
					<span className={nodeNameStyles.nodeNameText}>
						<span className={trashStyles.nodeLabel}>{node.name}</span>
						{/* On narrow screens the size and date columns give way to this line under the name. */}
						<span className={nodeNameStyles.nodeMeta}>
							{t(`trash.kind.${node.kind}`)}
							{size !== null && ` · ${size}`}
							{` · ${trashedAt}`}
						</span>
					</span>
				</label>
			</th>
			<td className={nodeTableStyles.columnLocation}>
				{entry.origin === null ? <span className="muted">{t('trash.originGone')}</span> : <LocationLink location={entry.origin} t={t} />}
			</td>
			<td className={nodeTableStyles.columnNumeric}>{size ?? <span aria-hidden="true">—</span>}</td>
			<td className={nodeTableStyles.columnNumeric}>
				<time dateTime={entry.trashedAt} title={fullDateFormat.format(trashedDate)}>
					{trashedAt}
				</time>
			</td>
			<td className={nodeTableStyles.columnNumeric}>
				<time dateTime={deletesOn.toISOString()}>{fullDateFormat.format(deletesOn)}</time>
			</td>
			<td className={nodeTableStyles.columnActions}>
				{node.kind === NODE_KIND.file && (
					<IconButton label={t('trash.previewLabel', { name: node.name })} icon={Eye} onClick={() => onPreview(entry)} />
				)}
				<button
					type="button"
					className="button button-quiet button-collapsible"
					aria-label={t('trash.restoreLabel', { name: node.name })}
					data-tooltip={t('trash.restore')}
					onClick={() => onRestore(entry)}
				>
					<RotateCcw size={ICON_SIZE.md} aria-hidden="true" />
					<span className="button-text">{t('trash.restore')}</span>
				</button>
			</td>
		</tr>
	);
}
