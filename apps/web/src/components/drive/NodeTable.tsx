import { Link2, MoreHorizontal, Star } from 'lucide-react';
import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import IconButton from '@/components/ui/IconButton';
import Menu from '@/components/ui/Menu';
import { dropFolderOf } from '@/domain/folderDrop';
import type { ItemGroup } from '@/domain/itemGroups';
import { useNow } from '@/hooks/useNow';
import { formatBytes } from '@/lib/formatBytes';
import { formatRelativeDate } from '@/lib/formatRelativeDate';

import type { DriveItem, ExtraColumn } from './driveItem';
import GroupCount from './GroupCount';
import { groupTitleOf } from './groupTitle';
import ItemName from './ItemName';
import LocationLink from './LocationLink';
import { menuItemsOf, type NodeActions } from './nodeActions';
import NodeIcon from './NodeIcon';
import SelectAllCheckbox from './SelectAllCheckbox';
import SortableHeader, { type TableSorting } from './SortableHeader';
import { useFolderDropTarget } from './useFolderDropTarget';
import { useItemDragSource } from './useItemDragSource';
import { changeSelection, type Selection } from './useSelection';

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

type NodeRowProps = {
	readonly item: DriveItem;
	readonly actions: NodeActions;
	readonly extraColumns: ReadonlyArray<ExtraColumn>;
	readonly selection: Selection | null;
	readonly now: Date;
	readonly fullDateFormat: Intl.DateTimeFormat;
};

const ICON_SIZE = 16;
// Name, size, date and actions are always there.
const FIXED_COLUMNS = 4;

export default function NodeTable({ caption, groups, actions, extraColumns, sorting, selection }: NodeTableProps): ReactElement {
	const { t, i18n } = useTranslation();
	const locale = i18n.resolvedLanguage ?? i18n.language;
	const fullDateFormat = new Intl.DateTimeFormat(locale, { dateStyle: 'long', timeStyle: 'short' });
	const now = useNow();
	const columnCount = FIXED_COLUMNS + extraColumns.length + (selection === null ? 0 : 1);

	return (
		<table className="node-table">
			<caption className="visually-hidden">{caption}</caption>
			<thead>
				<tr>
					{selection !== null && (
						<td className="column-select">
							<SelectAllCheckbox selection={selection} />
						</td>
					)}
					<SortableHeader field="name" label={t('folders.columns.name')} sorting={sorting} />
					{extraColumns.includes('location') && (
						<th scope="col" className="column-location">
							{t('folders.columns.location')}
						</th>
					)}
					{extraColumns.includes('sharedUntil') && (
						<th scope="col" className="column-numeric">
							{t('sharedView.until')}
						</th>
					)}
					<SortableHeader field="size" label={t('folders.columns.size')} sorting={sorting} className="column-numeric" />
					<SortableHeader field="modified" label={t('folders.columns.modified')} sorting={sorting} className="column-numeric" />
					<th scope="col" className="column-actions">
						<span className="visually-hidden">{t('folders.columns.actions')}</span>
					</th>
				</tr>
			</thead>
			{groups.map((group) => {
				const title = groupTitleOf(group.label, t);

				return (
					<tbody key={group.key}>
						{title !== null && (
							<tr className="group-row">
								<th scope="rowgroup" colSpan={columnCount} className="group-heading">
									{title}
									<GroupCount count={group.items.length} />
								</th>
							</tr>
						)}
						{group.items.map((item) => (
							<NodeRow
								key={item.node.id}
								item={item}
								actions={actions}
								extraColumns={extraColumns}
								selection={selection}
								now={now}
								fullDateFormat={fullDateFormat}
							/>
						))}
					</tbody>
				);
			})}
		</table>
	);
}

function NodeRow({ item, actions, extraColumns, selection, now, fullDateFormat }: NodeRowProps): ReactElement {
	const { t, i18n } = useTranslation();
	const locale = i18n.resolvedLanguage ?? i18n.language;
	const { node } = item;
	const updatedAt = new Date(node.updatedAt);
	const modified = formatRelativeDate(updatedAt, now, locale);
	const size = node.kind === 'file' ? formatBytes(node.sizeBytes, locale) : null;
	// On narrow screens the size and date columns give way to this line under the name.
	const meta = size === null ? modified : `${size} · ${modified}`;
	const isSelected = selection?.isSelected(node.id) === true;
	const dragSource = useItemDragSource(node, selection);
	const dropTarget = useFolderDropTarget(dropFolderOf(node));
	// Only a folder takes dropped items.
	const dropProps = node.kind === 'folder' ? dropTarget : {};

	return (
		<tr data-node-id={node.id} data-selected={isSelected ? '' : undefined} {...dragSource} {...dropProps}>
			{selection !== null && (
				<td className="column-select">
					<input
						type="checkbox"
						aria-label={t('bulk.select', { name: node.name })}
						checked={isSelected}
						onChange={(event) => changeSelection(event, node, selection)}
					/>
				</td>
			)}
			<th scope="row">
				<div className="node-name">
					<NodeIcon kind={node.kind} name={node.name} color={node.kind === 'folder' ? node.color : null} />
					<span className="node-name-text">
						<ItemName item={item} actions={actions} />
						<span className="node-meta">{meta}</span>
					</span>
				</div>
			</th>
			{extraColumns.includes('location') && (
				<td className="column-location">{item.location !== null && <LocationLink location={item.location} />}</td>
			)}
			{extraColumns.includes('sharedUntil') && (
				<td className="column-numeric">{item.sharedUntil === null ? null : fullDateFormat.format(new Date(item.sharedUntil))}</td>
			)}
			<td className="column-numeric">{size ?? <span aria-hidden="true">—</span>}</td>
			<td className="column-numeric">
				<time dateTime={node.updatedAt} title={fullDateFormat.format(updatedAt)}>
					{modified}
				</time>
			</td>
			<td className="column-actions">
				<div className="row-actions">
					<span className="row-quick" data-starred={node.isStarred ? '' : undefined}>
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
						label={t('folders.actionsLabel', { name: node.name })}
						tooltip={t('folders.actionsLabel', { name: node.name })}
						triggerClassName="button button-quiet button-icon"
						trigger={<MoreHorizontal size={ICON_SIZE} aria-hidden="true" />}
						placement="below-end"
						items={menuItemsOf(node, actions, t)}
					/>
				</div>
			</td>
		</tr>
	);
}
