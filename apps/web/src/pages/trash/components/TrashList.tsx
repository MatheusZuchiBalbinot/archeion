import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import type { TrashEntry } from '@archeion/shared';

import { formatBytes } from '@/lib/formatBytes';

type TrashListProps = {
	readonly entries: ReadonlyArray<TrashEntry>;
	readonly selected: ReadonlySet<string>;
	readonly onToggle: (entry: TrashEntry) => void;
	readonly onRestore: (entry: TrashEntry) => void;
};

export default function TrashList({ entries, selected, onToggle, onRestore }: TrashListProps): ReactElement {
	const { t, i18n } = useTranslation();
	const locale = i18n.resolvedLanguage ?? i18n.language;
	const dateFormat = new Intl.DateTimeFormat(locale, { dateStyle: 'short', timeStyle: 'short' });

	return (
		<ul className="folder-list">
			{entries.map((entry) => (
				<li key={entry.batchId} className="folder-row">
					<label className="trash-entry">
						<input type="checkbox" checked={selected.has(entry.batchId)} onChange={() => onToggle(entry)} />
						<span className="file-name">{entry.node.name}</span>
						<span className="muted">
							{t(`trash.kind.${entry.node.kind}`)}
							{entry.node.kind === 'file' && ` · ${formatBytes(entry.node.sizeBytes, locale)}`}
							{` · ${t('trash.trashedAt', { date: dateFormat.format(new Date(entry.trashedAt)) })}`}
						</span>
					</label>
					<div className="row-actions">
						<button
							type="button"
							className="button button-quiet"
							aria-label={t('trash.restoreLabel', { name: entry.node.name })}
							onClick={() => onRestore(entry)}
						>
							{t('trash.restore')}
						</button>
					</div>
				</li>
			))}
		</ul>
	);
}
