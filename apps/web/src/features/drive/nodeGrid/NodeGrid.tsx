import { MoreHorizontal } from 'lucide-react';
import { useId, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import { fileCategoryOf, NODE_KIND } from '@archeion/shared';

import Menu from '@/components/ui/overlays/menu/Menu';
import { GROUP_BY, ICON_SIZE } from '@/constants/archeion';
import driveStyles from '@/features/drive/drive.module.css';
import type { DriveItem } from '@/features/items/driveItem';
import ItemName from '@/features/items/itemName/ItemName';
import LocationLink from '@/features/items/LocationLink';
import { menuItemsOf } from '@/features/items/nodeActions';
import { useItemActions } from '@/features/items/nodeActionsContext';
import NodeIcon from '@/features/items/NodeIcon';
import { useSpotlight } from '@/features/items/spotlight/spotlightContext';
import Thumbnail from '@/features/items/thumbnail/Thumbnail';
import { useItemContextMenu } from '@/features/items/useItemContextMenu';
import { dropFolderOf } from '@/features/selection/domain/folderDrop/folderDrop';
import { useListSelection } from '@/features/selection/selectionContext';
import { useFolderDropTarget } from '@/features/selection/useFolderDropTarget';
import { useItemDragSource } from '@/features/selection/useItemDragSource';
import { changeSelection } from '@/features/selection/useSelection/useSelection';
import type { ItemGroup } from '@/features/viewMode/itemGroups/itemGroups';
import { formatBytes } from '@/lib/format/formatBytes';
import { formatRelativeDate } from '@/lib/format/formatRelativeDate';

import GroupCount from '../groupCount/GroupCount';
import { groupTitleOf } from '../groupTitle';
import { useRowFormat, type RowFormat } from '../nodeTableLayout';
import styles from './NodeGrid.module.css';

type NodeGridProps = {
	readonly groups: ReadonlyArray<ItemGroup<DriveItem>>;
};

type GroupSectionProps = {
	readonly title: string;
	readonly items: ReadonlyArray<DriveItem>;
};

type KindSectionsProps = {
	readonly items: ReadonlyArray<DriveItem>;
};

type GridSectionProps = {
	readonly title: string;
	readonly kind: 'folder' | 'file';
	readonly items: ReadonlyArray<DriveItem>;
};

type TileListProps = {
	readonly kind: 'folder' | 'file';
	readonly items: ReadonlyArray<DriveItem>;
};

type TileProps = {
	readonly item: DriveItem;
	readonly format: RowFormat;
};

export default function NodeGrid({ groups }: NodeGridProps): ReactElement {
	const { t } = useTranslation();
	const [first] = groups;
	const isUngrouped = groups.length === 1 && first?.label.by === GROUP_BY.none;

	if (isUngrouped) {
		return <KindSections items={first.items} />;
	}

	return (
		<div className={styles.nodeGrid}>
			{groups.map((group) => (
				<GroupSection key={group.key} title={groupTitleOf(group.label, t) ?? ''} items={group.items} />
			))}
		</div>
	);
}

// Folders as compact tiles, files as cards; also the quick access strip of My files.
export function TileList({ kind, items }: TileListProps): ReactElement {
	const format = useRowFormat();

	return (
		<ul className={driveStyles.tileList} data-kind={kind}>
			{items.map((item) => (
				<Tile key={item.node.id} item={item} format={format} />
			))}
		</ul>
	);
}

function KindSections({ items }: KindSectionsProps): ReactElement {
	const { t } = useTranslation();
	const folders = items.filter((item) => item.node.kind === NODE_KIND.folder);
	const files = items.filter((item) => item.node.kind === NODE_KIND.file);

	return (
		<div className={styles.nodeGrid}>
			{folders.length > 0 && <GridSection title={t('folders.sections.folders')} kind="folder" items={folders} />}
			{files.length > 0 && <GridSection title={t('folders.sections.files')} kind="file" items={files} />}
		</div>
	);
}

// A group's own heading over its folders, then its files, without the "Folders" and "Files" headings.
function GroupSection({ title, items }: GroupSectionProps): ReactElement {
	const headingId = useId();
	const folders = items.filter((item) => item.node.kind === NODE_KIND.folder);
	const files = items.filter((item) => item.node.kind === NODE_KIND.file);

	return (
		<section aria-labelledby={headingId} className="grid-section">
			<h2 id={headingId} className={driveStyles.gridHeading}>
				{title}
				<GroupCount count={items.length} />
			</h2>
			<div className={styles.gridGroup}>
				{folders.length > 0 && <TileList kind="folder" items={folders} />}
				{files.length > 0 && <TileList kind="file" items={files} />}
			</div>
		</section>
	);
}

function GridSection({ title, kind, items }: GridSectionProps): ReactElement {
	const headingId = useId();

	return (
		<section aria-labelledby={headingId} className="grid-section">
			<h2 id={headingId} className={driveStyles.gridHeading}>
				{title}
			</h2>
			<TileList kind={kind} items={items} />
		</section>
	);
}

function Tile({ item, format }: TileProps): ReactElement {
	const selection = useListSelection();
	const actions = useItemActions();
	const { t, locale, now } = format;
	const { node } = item;
	const modified = formatRelativeDate(new Date(node.updatedAt), now, locale);
	const isSelected = selection?.isSelected(node.id) === true;
	const isLit = useSpotlight().litId === node.id;
	const dragSource = useItemDragSource(node, selection);
	const { menuRef, opener } = useItemContextMenu();
	const dropTarget = useFolderDropTarget(dropFolderOf(node));
	// Only a folder takes dropped items.
	const dropProps = node.kind === NODE_KIND.folder ? dropTarget : {};
	const details = node.kind === NODE_KIND.file ? `${formatBytes(node.sizeBytes, locale)} · ${modified}` : modified;

	return (
		<li
			className={driveStyles.tile}
			data-node-id={node.id}
			data-kind={node.kind}
			data-selected={isSelected ? '' : undefined}
			data-spotlight={isLit ? '' : undefined}
			{...dragSource}
			{...opener}
			{...dropProps}
		>
			{selection !== null && (
				<input
					type="checkbox"
					className={driveStyles.tileSelect}
					aria-label={t('bulk.select', { name: node.name })}
					checked={isSelected}
					onChange={(event) => changeSelection(event, node, selection)}
				/>
			)}
			{node.kind === NODE_KIND.file && (
				<div className={driveStyles.tilePreview} data-category={fileCategoryOf(node.name)} aria-hidden="true">
					<Thumbnail file={node} iconSize={ICON_SIZE.hero} />
				</div>
			)}
			<div className={driveStyles.tileBody}>
				{node.kind === NODE_KIND.folder && (
					<NodeIcon kind="folder" name={node.name} size={ICON_SIZE.lg} color={node.color} />
				)}
				<div className={driveStyles.tileText}>
					<ItemName item={item} t={t} />
					<span className={styles.tileMeta}>
						{item.location === null ? details : <LocationLink location={item.location} t={t} />}
					</span>
				</div>
				<Menu
					ref={menuRef}
					label={t('folders.actionsLabel', { name: node.name })}
					tooltip={t('folders.actionsLabel', { name: node.name })}
					triggerClassName="button button-quiet button-icon"
					trigger={<MoreHorizontal size={ICON_SIZE.md} aria-hidden="true" />}
					placement="below-end"
					items={() => menuItemsOf(node, actions, t)}
				/>
			</div>
		</li>
	);
}
