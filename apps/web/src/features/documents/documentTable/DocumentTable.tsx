import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import type { DocumentEntry } from '@archeion/shared';

import { formatAmount, formatCalendarDate } from '@/features/details/domain/documentFields/documentFields';
import { fromLocatedNode } from '@/features/items/driveItem';
import ItemName from '@/features/items/itemName/ItemName';
import LocationLink from '@/features/items/LocationLink';
import type { NodeActions } from '@/features/items/nodeActions';
import NodeIcon from '@/features/items/NodeIcon';
import { cx } from '@/lib/cx';
import nodeNameStyles from '@/styles/nodeName.module.css';
import nodeTableStyles from '@/styles/nodeTable.module.css';

import styles from './DocumentTable.module.css';

type DocumentTableProps = {
	readonly entries: ReadonlyArray<DocumentEntry>;
	readonly actions: NodeActions;
};

type DocumentRowProps = {
	readonly entry: DocumentEntry;
	readonly actions: NodeActions;
};

export default function DocumentTable({ entries, actions }: DocumentTableProps): ReactElement {
	const { t } = useTranslation();

	return (
		<div className={cx('card', styles.documentsTableCard)}>
			<table className={cx(nodeTableStyles.nodeTable, styles.documentsTable)}>
				<caption className="visually-hidden">{t('documents.title')}</caption>
				<thead>
					<tr>
						<th scope="col">{t('documents.columns.name')}</th>
						<th scope="col">{t('documents.columns.kind')}</th>
						<th scope="col">{t('documents.columns.date')}</th>
						<th scope="col">{t('documents.columns.due')}</th>
						<th scope="col" className={styles.columnAmount}>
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
				<div className={nodeNameStyles.nodeName}>
					<NodeIcon kind={node.kind} name={node.name} color={null} />
					<span className={nodeNameStyles.nodeNameText}>
						<ItemName item={fromLocatedNode(entry.item)} actions={actions} />
					</span>
				</div>
			</th>
			<td>{t(`documents.kinds.${fields.documentKind}`)}</td>
			<td className={nodeTableStyles.columnNumeric}>{fields.documentDate === null ? '—' : formatCalendarDate(fields.documentDate, locale)}</td>
			<td className={nodeTableStyles.columnNumeric}>{fields.dueDate === null ? '—' : formatCalendarDate(fields.dueDate, locale)}</td>
			<td className={cx(nodeTableStyles.columnNumeric, styles.columnAmount)}>
				{fields.amountCents === null ? '—' : formatAmount(fields.amountCents, fields.currency, locale)}
			</td>
			<td className={styles.documentsCounterparty}>{fields.counterparty ?? '—'}</td>
			<td className={nodeTableStyles.columnLocation}>
				<LocationLink location={entry.item.location} />
			</td>
		</tr>
	);
}
