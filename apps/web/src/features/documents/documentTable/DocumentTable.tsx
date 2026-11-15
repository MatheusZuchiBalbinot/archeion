import type { TFunction } from 'i18next';
import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import type { DocumentEntry, DocumentSummary } from '@archeion/shared';

import { formatAmount, formatCalendarDate } from '@/features/details/domain/documentFields/documentFields';
import ActionsCell from '@/features/drive/actionsCell/ActionsCell';
import { fromLocatedNode } from '@/features/items/driveItem';
import ItemName from '@/features/items/itemName/ItemName';
import LocationLink from '@/features/items/LocationLink';
import NodeIcon from '@/features/items/NodeIcon';
import { useItemContextMenu } from '@/features/items/useItemContextMenu';
import SelectAllCheckbox from '@/features/selection/SelectAllCheckbox';
import { changeSelection, type Selection } from '@/features/selection/useSelection';
import { cx } from '@/lib/cx';
import { localeOf } from '@/lib/locale';
import nodeNameStyles from '@/styles/modules/nodeName.module.css';
import nodeTableStyles from '@/styles/modules/nodeTable.module.css';

import styles from './DocumentTable.module.css';

type DocumentTableProps = {
	readonly entries: ReadonlyArray<DocumentEntry>;
	// The sum of every document the filters keep, for the last line; null while it loads.
	readonly summary: DocumentSummary | null;
	readonly selection: Selection;
	readonly onPickCounterparty: (counterparty: string) => void;
};

type TotalRowProps = {
	readonly summary: DocumentSummary;
};

type DocumentRowProps = Omit<DocumentTableProps, 'entries' | 'summary'> & {
	readonly entry: DocumentEntry;
	// From the table: one subscription to the language per list, not one per row.
	readonly t: TFunction;
	readonly locale: string;
};

type CounterpartyButtonProps = {
	readonly counterparty: string;
	readonly onPick: (counterparty: string) => void;
	readonly t: TFunction;
};

export default function DocumentTable({ entries, summary, selection, onPickCounterparty }: DocumentTableProps): ReactElement {
	const { t, i18n } = useTranslation();
	const locale = localeOf(i18n);

	return (
		<div className={cx('card', styles.documentsTableCard)}>
			<table className={cx(nodeTableStyles.nodeTable, styles.documentsTable)}>
				<caption className="visually-hidden">{t('documents.title')}</caption>
				<thead>
					<tr>
						<td className={nodeTableStyles.columnSelect}>
							<SelectAllCheckbox selection={selection} />
						</td>
						<th scope="col">{t('documents.columns.name')}</th>
						<th scope="col" className={styles.columnKind}>
							{t('documents.columns.kind')}
						</th>
						<th scope="col" className={styles.columnDate}>
							{t('documents.columns.date')}
						</th>
						<th scope="col" className={styles.columnDue}>
							{t('documents.columns.due')}
						</th>
						<th scope="col" className={styles.columnAmount}>
							{t('documents.columns.amount')}
						</th>
						<th scope="col" className={styles.documentsCounterparty}>
							{t('documents.columns.counterparty')}
						</th>
						<th scope="col" className={styles.columnLocation}>
							{t('documents.columns.location')}
						</th>
						<th scope="col" className={nodeTableStyles.columnActions}>
							<span className="visually-hidden">{t('folders.columns.actions')}</span>
						</th>
					</tr>
				</thead>
				<tbody>
					{entries.map((entry) => (
						<DocumentRow key={entry.item.node.id} entry={entry} selection={selection} onPickCounterparty={onPickCounterparty} t={t} locale={locale} />
					))}
				</tbody>
				{summary !== null && <TotalRow summary={summary} />}
			</table>
		</div>
	);
}

function DocumentRow({ entry, selection, onPickCounterparty, t, locale }: DocumentRowProps): ReactElement {
	const { fields } = entry;
	const { node } = entry.item;
	const isSelected = selection.isSelected(node.id);
	const { menuRef, opener } = useItemContextMenu();
	const kind = t(`documents.kinds.${fields.documentKind}`);
	const date = fields.documentDate === null ? null : formatCalendarDate(fields.documentDate, locale);

	return (
		<tr data-node-id={node.id} data-selected={isSelected ? '' : undefined} {...opener}>
			<td className={nodeTableStyles.columnSelect}>
				<input
					type="checkbox"
					aria-label={t('bulk.select', { name: node.name })}
					checked={isSelected}
					onChange={(event) => changeSelection(event, node, selection)}
				/>
			</td>
			<th scope="row">
				<div className={nodeNameStyles.nodeName}>
					<NodeIcon kind={node.kind} name={node.name} color={null} />
					<span className={nodeNameStyles.nodeNameText}>
						<ItemName item={fromLocatedNode(entry.item)} t={t} />
						{/* On narrow screens the kind and date columns give way to this line under the name. */}
						<span className={cx(nodeNameStyles.nodeMeta, styles.documentsMeta)}>{date === null ? kind : `${kind} · ${date}`}</span>
					</span>
				</div>
			</th>
			<td className={styles.columnKind}>{kind}</td>
			<td className={cx(nodeTableStyles.columnNumeric, styles.columnDate)}>{date ?? '—'}</td>
			<td className={cx(nodeTableStyles.columnNumeric, styles.columnDue)}>
				{fields.dueDate === null ? '—' : formatCalendarDate(fields.dueDate, locale)}
			</td>
			<td className={cx(nodeTableStyles.columnNumeric, styles.columnAmount)}>
				{fields.amountCents === null ? '—' : formatAmount(fields.amountCents, fields.currency, locale)}
			</td>
			<td className={styles.documentsCounterparty}>
				{fields.counterparty === null ? '—' : <CounterpartyButton counterparty={fields.counterparty} onPick={onPickCounterparty} t={t} />}
			</td>
			<td className={cx(nodeTableStyles.columnLocation, styles.columnLocation)}>
				<LocationLink location={entry.item.location} t={t} />
			</td>
			<ActionsCell node={node} menuRef={menuRef} t={t} />
		</tr>
	);
}

// The last line: how many documents the filters keep and what they add up to, under the amounts.
// Each currency on a line of its own: amounts in different currencies are never added.
function TotalRow({ summary }: TotalRowProps): ReactElement {
	const { t, i18n } = useTranslation();
	const locale = localeOf(i18n);

	return (
		<tfoot className={styles.documentsTotal}>
			<tr>
				{/* Over the select box and the name; every other column keeps a cell, so the total stays
				    under the amounts whichever of them a narrow card hides, and the band spans the table. */}
				<th scope="row" colSpan={2}>
					{t('documents.summary.total', { count: summary.count })}
				</th>
				<td className={styles.columnKind} aria-hidden="true" />
				<td className={styles.columnDate} aria-hidden="true" />
				<td className={styles.columnDue} aria-hidden="true" />
				<td className={cx(nodeTableStyles.columnNumeric, styles.columnAmount)}>
					{summary.totals.length === 0
						? '—'
						: summary.totals.map((total) => <span key={total.currency}>{formatAmount(total.amountCents, total.currency, locale)}</span>)}
				</td>
				<td className={styles.documentsCounterparty} aria-hidden="true" />
				<td className={styles.columnLocation} aria-hidden="true" />
				<td aria-hidden="true" />
			</tr>
		</tfoot>
	);
}

// The party's other documents a click away: it filters the page by it.
function CounterpartyButton({ counterparty, onPick, t }: CounterpartyButtonProps): ReactElement {
	return (
		<button
			type="button"
			className={styles.counterpartyButton}
			aria-label={t('documents.filters.byCounterparty', { name: counterparty })}
			onClick={() => onPick(counterparty)}
		>
			{counterparty}
		</button>
	);
}
