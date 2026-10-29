import { RotateCcw } from 'lucide-react';
import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import type { TrashEntry } from '@archeion/shared';

import NodeIcon from '@/components/files/NodeIcon';
import { formatBytes } from '@/lib/formatBytes';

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
	readonly dateFormat: Intl.DateTimeFormat;
};

const ICON_SIZE = 16;

export default function TrashList({ entries, selected, onToggle, onRestore }: TrashListProps): ReactElement {
	const { t, i18n } = useTranslation();
	const locale = i18n.resolvedLanguage ?? i18n.language;
	const dateFormat = new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' });

	return (
		<table className="node-table">
			<caption className="visually-hidden">{t('trash.heading')}</caption>
			<thead>
				<tr>
					<th scope="col">{t('folders.columns.name')}</th>
					<th scope="col" className="column-numeric">
						{t('folders.columns.size')}
					</th>
					<th scope="col" className="column-numeric">
						{t('trash.columns.trashedAt')}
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
						dateFormat={dateFormat}
					/>
				))}
			</tbody>
		</table>
	);
}

function TrashRow({ entry, isSelected, onToggle, onRestore, locale, dateFormat }: TrashRowProps): ReactElement {
	const { t } = useTranslation();
	const { node } = entry;
	const size = node.kind === 'file' ? formatBytes(node.sizeBytes, locale) : null;
	const trashedAt = dateFormat.format(new Date(entry.trashedAt));

	return (
		<tr>
			<th scope="row">
				<label className="node-name">
					<input type="checkbox" checked={isSelected} onChange={() => onToggle(entry)} />
					<NodeIcon kind={node.kind} name={node.name} />
					<span className="node-name-text">
						<span className="node-label">{node.name}</span>
						{/* On narrow screens the size and date columns give way to this line under the name. */}
						<span className="node-meta">
							{t(`trash.kind.${node.kind}`)}
							{size !== null && ` · ${size}`}
							{` · ${t('trash.trashedAt', { date: trashedAt })}`}
						</span>
					</span>
				</label>
			</th>
			<td className="column-numeric">{size}</td>
			<td className="column-numeric">{trashedAt}</td>
			<td className="column-actions">
				<button
					type="button"
					className="button button-quiet"
					aria-label={t('trash.restoreLabel', { name: node.name })}
					onClick={() => onRestore(entry)}
				>
					<RotateCcw size={ICON_SIZE} aria-hidden="true" />
					{t('trash.restore')}
				</button>
			</td>
		</tr>
	);
}
