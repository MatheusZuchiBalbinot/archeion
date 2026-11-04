import { Link2, MoreHorizontal, Star } from 'lucide-react';
import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import type { NodeDto } from '@archeion/shared';

import IconButton from '@/components/ui/IconButton';
import Menu from '@/components/ui/overlays/menu/Menu';
import type { DriveItem, ExtraColumn } from '@/features/items/driveItem';
import ItemName from '@/features/items/itemName/ItemName';
import LocationLink from '@/features/items/LocationLink';
import { menuItemsOf, type NodeActions } from '@/features/items/nodeActions';
import NodeIcon from '@/features/items/NodeIcon';
import { useSpotlight } from '@/features/items/spotlight/spotlightContext';
import { dropFolderOf } from '@/features/selection/domain/folderDrop/folderDrop';
import SelectAllCheckbox from '@/features/selection/SelectAllCheckbox';
import { useFolderDropTarget } from '@/features/selection/useFolderDropTarget';
import { useItemDragSource } from '@/features/selection/useItemDragSource';
import { changeSelection, type Selection } from '@/features/selection/useSelection';
import type { ItemGroup } from '@/features/viewMode/itemGroups/itemGroups';
import { formatBytes } from '@/lib/formatBytes';
import { formatRelativeDate } from '@/lib/formatRelativeDate';
import nodeNameStyles from '@/styles/nodeName.module.css';
import nodeTableStyles from '@/styles/nodeTable.module.css';

import { isExpiringSoon } from '../domain/shareExpiry/shareExpiry';
import GroupCount from '../groupCount/GroupCount';
import { groupTitleOf } from '../groupTitle';
import { columnCountOf, HEADER_ROWS, useRowFormat, type RowFormat } from '../nodeTableLayout';
import SortableHeader, { type TableSorting } from '../sortableHeader/SortableHeader';
import styles from './NodeTable.module.css';

export type NodeRowProps = {
	readonly item: DriveItem;
	readonly actions: NodeActions;
	readonly extraColumns: ReadonlyArray<ExtraColumn>;
	readonly selection: Selection | null;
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
	readonly selection: Selection | null;
};

type NodeTableProps = {
	readonly caption: string;
	// One body per group, under a heading row; an ungrouped list is one group without one.
	readonly groups: ReadonlyArray<ItemGroup<DriveItem>>;
	readonly actions: NodeActions;
	// Across folders, a column says where each item is; in Shared, another says until when.
	readonly extraColumns: ReadonlyArray<ExtraColumn>;
	// Inside a folder the headers sort it; across folders the order is the view's own.
	readonly sorting: TableSorting | null;
	// Inside a folder each row can be selected, for actions on several at once.
	readonly selection: Selection | null;
};

const ICON_SIZE = 16;

type SelectCellProps = {
	readonly node: NodeDto;
	readonly selection: Selection;
	readonly isSelected: boolean;
};

type ExtraCellsProps = Pick<NodeRowProps, 'item' | 'extraColumns' | 'format'>;

type ActionsCellProps = {
	readonly node: NodeDto;
	readonly actions: NodeActions;
};

type SharedUntilProps = {
	readonly until: string;
	readonly format: RowFormat;
};

export default function NodeTable({ caption, groups, actions, extraColumns, sorting, selection }: NodeTableProps): ReactElement {
	const { t } = useTranslation();
	const format = useRowFormat();
	const columnCount = columnCountOf(extraColumns, selection);

	return (
		<table className={nodeTableStyles.nodeTable}>
			<caption className="visually-hidden">{caption}</caption>
			<NodeTableHead extraColumns={extraColumns} sorting={sorting} selection={selection} />
			{groups.map((group) => {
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
						{group.items.map((item) => (
							<NodeRow key={item.node.id} item={item} actions={actions} extraColumns={extraColumns} selection={selection} format={format} />
						))}
					</tbody>
				);
			})}
		</table>
	);
}

export function NodeTableHead({ extraColumns, sorting, selection }: NodeTableHeadProps): ReactElement {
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
				<SortableHeader field="size" label={t('folders.columns.size')} sorting={sorting} className={nodeTableStyles.columnNumeric} />
				<SortableHeader field="modified" label={t('folders.columns.modified')} sorting={sorting} className={nodeTableStyles.columnNumeric} />
				<th scope="col" className={nodeTableStyles.columnActions}>
					<span className="visually-hidden">{t('folders.columns.actions')}</span>
				</th>
			</tr>
		</thead>
	);
}

export function NodeRow({ item, actions, extraColumns, selection, format, virtualRow }: NodeRowProps): ReactElement {
	const { i18n } = useTranslation();
	const { now, fullDateFormat } = format;
	const locale = i18n.resolvedLanguage ?? i18n.language;
	const { node } = item;
	const updatedAt = new Date(node.updatedAt);
	const modified = formatRelativeDate(updatedAt, now, locale);
	const size = node.kind === 'file' ? formatBytes(node.sizeBytes, locale) : null;
	// On narrow screens the size and date columns give way to this line under the name.
	const meta = size === null ? modified : `${size} · ${modified}`;
	const isSelected = selection?.isSelected(node.id) === true;
	const isLit = useSpotlight().litId === node.id;
	const dragSource = useItemDragSource(node, selection);
	const dropTarget = useFolderDropTarget(dropFolderOf(node));
	// Only a folder takes dropped items.
	const dropProps = node.kind === 'folder' ? dropTarget : {};

	return (
		<tr
			ref={virtualRow?.ref}
			data-index={virtualRow?.index}
			aria-rowindex={virtualRow === undefined ? undefined : virtualRow.index + HEADER_ROWS + 1}
			data-node-id={node.id}
			data-selected={isSelected ? '' : undefined}
			data-spotlight={isLit ? '' : undefined}
			{...dragSource}
			{...dropProps}
		>
			{selection !== null && <SelectCell node={node} selection={selection} isSelected={isSelected} />}
			<th scope="row">
				<div className={nodeNameStyles.nodeName}>
					<NodeIcon kind={node.kind} name={node.name} color={node.kind === 'folder' ? node.color : null} />
					<span className={nodeNameStyles.nodeNameText}>
						<ItemName item={item} actions={actions} />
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
			<ActionsCell node={node} actions={actions} />
		</tr>
	);
}

function SelectCell({ node, selection, isSelected }: SelectCellProps): ReactElement {
	const { t } = useTranslation();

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

// The columns only some views have, in the order of the header's.
function ExtraCells({ item, extraColumns, format }: ExtraCellsProps): ReactElement {
	return (
		<>
			{extraColumns.includes('location') && (
				<td className={nodeTableStyles.columnLocation}>{item.location !== null && <LocationLink location={item.location} />}</td>
			)}
			{extraColumns.includes('sharedUntil') && (
				<td className={nodeTableStyles.columnNumeric}>{item.sharedUntil !== null && <SharedUntil until={item.sharedUntil} format={format} />}</td>
			)}
		</>
	);
}

function ActionsCell({ node, actions }: ActionsCellProps): ReactElement {
	const { t } = useTranslation();
	const actionsLabel = t('folders.actionsLabel', { name: node.name });

	return (
		<td className={nodeTableStyles.columnActions}>
			<div className={styles.rowActions}>
				<span className={styles.rowQuick} data-starred={node.isStarred ? '' : undefined}>
					{node.kind === 'file' && (
						<IconButton label={t('shares.shareLabel', { name: node.name })} icon={Link2} onClick={() => actions.onShare(node)} />
					)}
					<IconButton
						label={t('favorites.toggle', { name: node.name })}
						icon={Star}
						isPressed={node.isStarred}
						onClick={() => actions.onToggleStar(node)}
					/>
				</span>
				<Menu
					label={actionsLabel}
					tooltip={actionsLabel}
					triggerClassName="button button-quiet button-icon"
					trigger={<MoreHorizontal size={ICON_SIZE} aria-hidden="true" />}
					placement="below-end"
					items={menuItemsOf(node, actions, t)}
				/>
			</div>
		</td>
	);
}

// A link about to stop working is marked in words, not by color alone.
function SharedUntil({ until, format }: SharedUntilProps): ReactElement {
	const { t } = useTranslation();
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
