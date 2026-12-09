import type { TFunction } from 'i18next';
import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import { NODE_KIND, type NodeDto } from '@archeion/shared';

import type { DriveItem, ExtraColumn } from '@/features/items/driveItem';
import ItemName from '@/features/items/itemName/ItemName';
import LocationLink from '@/features/items/LocationLink';
import NodeIcon from '@/features/items/NodeIcon';
import { useSpotlight } from '@/features/items/spotlight/spotlightContext';
import { useItemContextMenu } from '@/features/items/useItemContextMenu';
import { dropFolderOf } from '@/features/selection/domain/folderDrop/folderDrop';
import SelectAllCheckbox from '@/features/selection/SelectAllCheckbox';
import { useListSelection } from '@/features/selection/selectionContext';
import { useFolderDropTarget } from '@/features/selection/useFolderDropTarget';
import { useItemDragSource } from '@/features/selection/useItemDragSource';
import { changeSelection, type Selection } from '@/features/selection/useSelection/useSelection';
import type { ItemGroup } from '@/features/viewMode/itemGroups/itemGroups';
import { formatBytes } from '@/lib/format/formatBytes';
import { formatRelativeDate } from '@/lib/format/formatRelativeDate';
import nodeNameStyles from '@/styles/modules/nodeName.module.css';
import nodeTableStyles from '@/styles/modules/nodeTable.module.css';

import ActionsCell from '../actionsCell/ActionsCell';
import { isExpiringSoon } from '../domain/shareExpiry/shareExpiry';
import GroupCount from '../groupCount/GroupCount';
import { groupTitleOf } from '../groupTitle';
import { columnCountOf, HEADER_ROWS, useRowFormat, type RowFormat } from '../nodeTableLayout';
import SortableHeader, { type TableSorting } from '../sortableHeader/SortableHeader';
import styles from './NodeTable.module.css';
import { useRowsInStages } from './useRowsInStages';

export type NodeRowProps = {
	readonly item: DriveItem;
	readonly extraColumns: ReadonlyArray<ExtraColumn>;
	readonly format: RowFormat;
	// In a long list drawn a window at a time: the row's place, for measuring it and for screen readers.
	readonly virtualRow?: VirtualRow;
};

export type VirtualRow = {
	readonly index: number;
	readonly ref: (element: HTMLTableRowElement | null) => void;
};

export type NodeTableHeadProps = {
	readonly extraColumns: ReadonlyArray<ExtraColumn>;
	readonly sorting: TableSorting | null;
};

type NodeTableProps = {
	readonly caption: string;
	// One body per group, under a heading row; an ungrouped list is one group without one.
	readonly groups: ReadonlyArray<ItemGroup<DriveItem>>;
	// Across folders, a column says where each item is; in Shared, another says until when.
	readonly extraColumns: ReadonlyArray<ExtraColumn>;
	// Inside a folder the headers sort it; across folders the order is the view's own.
	readonly sorting: TableSorting | null;
	// Inside a folder each row can be selected, for actions on several at once.
};

// A group as far as the rows drawn so far reach into it.
type VisibleGroup = {
	readonly group: ItemGroup<DriveItem>;
	readonly items: ReadonlyArray<DriveItem>;
};

type SelectCellProps = {
	readonly node: NodeDto;
	readonly selection: Selection;
	readonly isSelected: boolean;
	readonly t: TFunction;
};

type ExtraCellsProps = Pick<NodeRowProps, 'item' | 'extraColumns' | 'format'>;

type SharedUntilProps = {
	readonly until: string;
	readonly format: RowFormat;
};

export default function NodeTable({ caption, groups, extraColumns, sorting }: NodeTableProps): ReactElement {
	const selection = useListSelection();
	const format = useRowFormat();
	const { t } = format;
	const columnCount = columnCountOf(extraColumns, selection);
	const itemCount = groups.reduce((count, group) => count + group.items.length, 0);
	const visibleCount = useRowsInStages(itemCount);
	const visibleGroups = firstItemsOf(groups, visibleCount);

	return (
		<table className={nodeTableStyles.nodeTable}>
			<caption className="visually-hidden">{caption}</caption>
			<NodeTableHead extraColumns={extraColumns} sorting={sorting} />
			{visibleGroups.map(({ group, items }) => {
				const title = groupTitleOf(group.label, t);

				return (
					<tbody key={group.key}>
						{title !== null && (
							<tr className={nodeTableStyles.groupRow}>
								<th scope="rowgroup" colSpan={columnCount} className={nodeTableStyles.groupHeading}>
									{title}
									<GroupCount count={group.items.length} />
								</th>
							</tr>
						)}
						{items.map((item) => (
							<NodeRow key={item.node.id} item={item} extraColumns={extraColumns} format={format} />
						))}
					</tbody>
				);
			})}
		</table>
	);
}

export function NodeTableHead({ extraColumns, sorting }: NodeTableHeadProps): ReactElement {
	const selection = useListSelection();
	const { t } = useTranslation();

	return (
		<thead>
			<tr>
				{selection !== null && (
					<td className={nodeTableStyles.columnSelect}>
						<SelectAllCheckbox selection={selection} />
					</td>
				)}
				<SortableHeader field="name" label={t('folders.columns.name')} sorting={sorting} />
				{extraColumns.includes('location') && (
					<th scope="col" className={nodeTableStyles.columnLocation}>
						{t('folders.columns.location')}
					</th>
				)}
				{extraColumns.includes('sharedUntil') && (
					<th scope="col" className={nodeTableStyles.columnNumeric}>
						{t('sharedView.until')}
					</th>
				)}
				<SortableHeader
					field="size"
					label={t('folders.columns.size')}
					sorting={sorting}
					className={nodeTableStyles.columnNumeric}
				/>
				<SortableHeader
					field="modified"
					label={t('folders.columns.modified')}
					sorting={sorting}
					className={nodeTableStyles.columnNumeric}
				/>
				<th scope="col" className={nodeTableStyles.columnActions}>
					<span className="visually-hidden">{t('folders.columns.actions')}</span>
				</th>
			</tr>
		</thead>
	);
}

export function NodeRow({ item, extraColumns, format, virtualRow }: NodeRowProps): ReactElement {
	const selection = useListSelection();
	const { t, locale, now, fullDateFormat } = format;
	const { node } = item;
	const updatedAt = new Date(node.updatedAt);
	const modified = formatRelativeDate(updatedAt, now, locale);
	const size = sizeLabelOf(item, locale, t);
	// On narrow screens the size and date columns give way to this line under the name.
	const meta = size === null ? modified : `${size} · ${modified}`;
	const isSelected = selection?.isSelected(node.id) === true;
	const isLit = useSpotlight().litId === node.id;
	const dragSource = useItemDragSource(node, selection);
	const { menuRef, opener } = useItemContextMenu();
	const dropTarget = useFolderDropTarget(dropFolderOf(node));
	// Only a folder takes dropped items.
	const dropProps = node.kind === NODE_KIND.folder ? dropTarget : {};

	return (
		<tr
			ref={virtualRow?.ref}
			data-index={virtualRow?.index}
			aria-rowindex={virtualRow === undefined ? undefined : virtualRow.index + HEADER_ROWS + 1}
			data-node-id={node.id}
			data-selected={isSelected ? '' : undefined}
			data-spotlight={isLit ? '' : undefined}
			{...dragSource}
			{...opener}
			{...dropProps}
		>
			{selection !== null && <SelectCell node={node} selection={selection} isSelected={isSelected} t={t} />}
			<th scope="row">
				<div className={nodeNameStyles.nodeName}>
					<NodeIcon kind={node.kind} name={node.name} color={node.kind === NODE_KIND.folder ? node.color : null} />
					<span className={nodeNameStyles.nodeNameText}>
						<ItemName item={item} t={t} />
						<span className={nodeNameStyles.nodeMeta}>{meta}</span>
					</span>
				</div>
			</th>
			<ExtraCells item={item} extraColumns={extraColumns} format={format} />
			<td className={nodeTableStyles.columnNumeric}>{size ?? <span aria-hidden="true">—</span>}</td>
			<td className={nodeTableStyles.columnNumeric}>
				<time dateTime={node.updatedAt} title={fullDateFormat.format(updatedAt)}>
					{modified}
				</time>
			</td>
			<ActionsCell node={node} menuRef={menuRef} t={t} />
		</tr>
	);
}

function SelectCell({ node, selection, isSelected, t }: SelectCellProps): ReactElement {
	return (
		<td className={nodeTableStyles.columnSelect}>
			<input
				type="checkbox"
				aria-label={t('bulk.select', { name: node.name })}
				checked={isSelected}
				onChange={(event) => changeSelection(event, node, selection)}
			/>
		</td>
	);
}

function ExtraCells({ item, extraColumns, format }: ExtraCellsProps): ReactElement {
	return (
		<>
			{extraColumns.includes('location') && (
				<td className={nodeTableStyles.columnLocation}>
					{item.location !== null && <LocationLink location={item.location} t={format.t} />}
				</td>
			)}
			{extraColumns.includes('sharedUntil') && (
				<td className={nodeTableStyles.columnNumeric}>
					{item.sharedUntil !== null && <SharedUntil until={item.sharedUntil} format={format} />}
				</td>
			)}
		</>
	);
}

// A link about to stop working is marked in words, not by color alone.
function SharedUntil({ until, format }: SharedUntilProps): ReactElement {
	const { t } = format;
	const date = new Date(until);
	const isSoon = isExpiringSoon(date, format.now);

	return (
		<span className={styles.sharedUntil} data-soon={isSoon ? '' : undefined}>
			<time dateTime={until} title={format.fullDateFormat.format(date)}>
				{format.shortDateFormat.format(date)}
			</time>
			{isSoon && <span className={styles.sharedUntilSoon}>{t('sharedView.expiresSoon')}</span>}
		</span>
	);
}

// The groups cut after the first `count` items: the groups past them wait with their headings.
function firstItemsOf(groups: ReadonlyArray<ItemGroup<DriveItem>>, count: number): ReadonlyArray<VisibleGroup> {
	const visible: Array<VisibleGroup> = [];
	let left = count;

	for (const group of groups) {
		if (left <= 0) {
			break;
		}

		const items = group.items.slice(0, left);

		visible.push({ group, items });
		left -= items.length;
	}

	return visible;
}

// A file's size; a folder's count of its own items where the listing gives it ("12 items").
function sizeLabelOf(item: DriveItem, locale: string, t: TFunction): string | null {
	if (item.node.kind === NODE_KIND.file) {
		return formatBytes(item.node.sizeBytes, locale);
	}

	return item.childCount === null ? null : t('folders.itemCount', { count: item.childCount });
}
