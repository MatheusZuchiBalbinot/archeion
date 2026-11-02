import { RotateCcw } from 'lucide-react';
import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import { TRASH_RETENTION_DAYS, type TrashEntry } from '@archeion/shared';

import LocationLink from '@/components/nodes/LocationLink/LocationLink';
import NodeIcon from '@/components/nodes/NodeIcon/NodeIcon';
import { useDismissibleTooltip } from '@/components/ui/useDismissibleTooltip/useDismissibleTooltip';
import { useNow } from '@/hooks/useNow';
import { formatBytes } from '@/lib/formatBytes';
import { formatRelativeDate } from '@/lib/formatRelativeDate';

type TrashListProps = {
	readonly entries: ReadonlyArray<TrashEntry>;
	readonly selected: ReadonlySet<string>;
	readonly onToggle: (entry: TrashEntry) => void;
	readonly onRestore: (entry: TrashEntry) => void;
};

type TrashRowProps = {
	readonly entry: TrashEntry;
	readonly isSelected: boolean;
	readonly onToggle: (entry: TrashEntry) => void;
	readonly onRestore: (entry: TrashEntry) => void;
	readonly locale: string;
	readonly now: Date;
	readonly fullDateFormat: Intl.DateTimeFormat;
};

const ICON_SIZE = 16;
const MS_PER_DAY = 24 * 60 * 60 * 1000;

export default function TrashList({ entries, selected, onToggle, onRestore }: TrashListProps): ReactElement {
	const { t, i18n } = useTranslation();
	const locale = i18n.resolvedLanguage ?? i18n.language;
	const fullDateFormat = new Intl.DateTimeFormat(locale, { dateStyle: 'medium' });
	const now = useNow();

	return (
		<table className="node-table">
			<caption className="visually-hidden">{t('trash.heading')}</caption>
			<thead>
				<tr>
					<th scope="col">{t('folders.columns.name')}</th>
					<th scope="col" className="column-location">
						{t('trash.columns.origin')}
					</th>
					<th scope="col" className="column-numeric">
						{t('folders.columns.size')}
					</th>
					<th scope="col" className="column-numeric">
						{t('trash.columns.trashedAt')}
					</th>
					<th scope="col" className="column-numeric">
						{t('trash.columns.deletesOn')}
					</th>
					<th scope="col" className="column-actions">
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
						locale={locale}
						now={now}
						fullDateFormat={fullDateFormat}
					/>
				))}
			</tbody>
		</table>
	);
}

function TrashRow({ entry, isSelected, onToggle, onRestore, locale, now, fullDateFormat }: TrashRowProps): ReactElement {
	const { t } = useTranslation();
	const tooltip = useDismissibleTooltip();
	const { node } = entry;
	const size = node.kind === 'file' ? formatBytes(node.sizeBytes, locale) : null;
	const trashedDate = new Date(entry.trashedAt);
	const trashedAt = formatRelativeDate(trashedDate, now, locale);
	const deletesOn = new Date(trashedDate.getTime() + TRASH_RETENTION_DAYS * MS_PER_DAY);

	return (
		<tr>
			<th scope="row">
				<label className="node-name">
					<input type="checkbox" checked={isSelected} onChange={() => onToggle(entry)} />
					<NodeIcon kind={node.kind} name={node.name} color={node.kind === 'folder' ? node.color : null} />
					<span className="node-name-text">
						<span className="node-label">{node.name}</span>
						{/* On narrow screens the size and date columns give way to this line under the name. */}
						<span className="node-meta">
							{t(`trash.kind.${node.kind}`)}
							{size !== null && ` · ${size}`}
							{` · ${trashedAt}`}
						</span>
					</span>
				</label>
			</th>
			<td className="column-location">
				{entry.origin === null ? <span className="muted">{t('trash.originGone')}</span> : <LocationLink location={entry.origin} />}
			</td>
			<td className="column-numeric">{size ?? <span aria-hidden="true">—</span>}</td>
			<td className="column-numeric">
				<time dateTime={entry.trashedAt} title={fullDateFormat.format(trashedDate)}>
					{trashedAt}
				</time>
			</td>
			<td className="column-numeric">
				<time dateTime={deletesOn.toISOString()}>{fullDateFormat.format(deletesOn)}</time>
			</td>
			<td className="column-actions">
				<button
					type="button"
					className="button button-quiet button-collapsible"
					aria-label={t('trash.restoreLabel', { name: node.name })}
					data-tooltip={t('trash.restore')}
					onClick={() => onRestore(entry)}
					{...tooltip}
				>
					<RotateCcw size={ICON_SIZE} aria-hidden="true" />
					<span className="button-text">{t('trash.restore')}</span>
				</button>
			</td>
		</tr>
	);
}
