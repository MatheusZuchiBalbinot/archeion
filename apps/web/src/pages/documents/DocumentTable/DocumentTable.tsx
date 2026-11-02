import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import type { DocumentEntry } from '@archeion/shared';

import { fromLocatedNode } from '@/components/nodes/driveItem/driveItem';
import ItemName from '@/components/nodes/ItemName/ItemName';
import LocationLink from '@/components/nodes/LocationLink/LocationLink';
import type { NodeActions } from '@/components/nodes/nodeActions/nodeActions';
import NodeIcon from '@/components/nodes/NodeIcon/NodeIcon';
import { formatAmount, formatCalendarDate } from '@/domain/items/documentFields';

type DocumentTableProps = {
	readonly entries: ReadonlyArray<DocumentEntry>;
	readonly actions: NodeActions;
};

type DocumentRowProps = {
	readonly entry: DocumentEntry;
	readonly actions: NodeActions;
};

/**
 * The documents with what was read from them: kind, date, due date, amount and the other party, and
 * where each file is. A name opens the file, as anywhere in the drive.
 */
export default function DocumentTable({ entries, actions }: DocumentTableProps): ReactElement {
	const { t } = useTranslation();

	return (
		<div className="card documents-table-card">
			<table className="node-table documents-table">
				<caption className="visually-hidden">{t('documents.title')}</caption>
				<thead>
					<tr>
						<th scope="col">{t('documents.columns.name')}</th>
						<th scope="col">{t('documents.columns.kind')}</th>
						<th scope="col">{t('documents.columns.date')}</th>
						<th scope="col">{t('documents.columns.due')}</th>
						<th scope="col" className="column-amount">
							{t('documents.columns.amount')}
						</th>
						<th scope="col">{t('documents.columns.counterparty')}</th>
						<th scope="col">{t('documents.columns.location')}</th>
					</tr>
				</thead>
				<tbody>
					{entries.map((entry) => (
						<DocumentRow key={entry.item.node.id} entry={entry} actions={actions} />
					))}
				</tbody>
			</table>
		</div>
	);
}

function DocumentRow({ entry, actions }: DocumentRowProps): ReactElement {
	const { t, i18n } = useTranslation();
	const locale = i18n.resolvedLanguage ?? i18n.language;
	const { fields } = entry;
	const { node } = entry.item;

	return (
		<tr>
			<th scope="row">
				<div className="node-name">
					<NodeIcon kind={node.kind} name={node.name} color={null} />
					<span className="node-name-text">
						<ItemName item={fromLocatedNode(entry.item)} actions={actions} />
					</span>
				</div>
			</th>
			<td>{t(`documents.kinds.${fields.documentKind}`)}</td>
			<td className="column-numeric">{fields.documentDate === null ? '—' : formatCalendarDate(fields.documentDate, locale)}</td>
			<td className="column-numeric">{fields.dueDate === null ? '—' : formatCalendarDate(fields.dueDate, locale)}</td>
			<td className="column-numeric column-amount">
				{fields.amountCents === null ? '—' : formatAmount(fields.amountCents, fields.currency, locale)}
			</td>
			<td className="documents-counterparty">{fields.counterparty ?? '—'}</td>
			<td className="column-location">
				<LocationLink location={entry.item.location} />
			</td>
		</tr>
	);
}
