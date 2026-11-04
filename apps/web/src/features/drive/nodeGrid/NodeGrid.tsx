import { MoreHorizontal } from 'lucide-react';
import { useId, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import { fileCategoryOf } from '@archeion/shared';

import Menu from '@/components/ui/overlays/menu/Menu';
import driveStyles from '@/features/drive/drive.module.css';
import type { DriveItem } from '@/features/items/driveItem';
import ItemName from '@/features/items/itemName/ItemName';
import LocationLink from '@/features/items/LocationLink';
import { menuItemsOf, type NodeActions } from '@/features/items/nodeActions';
import NodeIcon from '@/features/items/NodeIcon';
import { useSpotlight } from '@/features/items/spotlight/spotlightContext';
import Thumbnail from '@/features/items/thumbnail/Thumbnail';
import { dropFolderOf } from '@/features/selection/domain/folderDrop/folderDrop';
import { useFolderDropTarget } from '@/features/selection/useFolderDropTarget';
import { useItemDragSource } from '@/features/selection/useItemDragSource';
import { changeSelection, type Selection } from '@/features/selection/useSelection';
import type { ItemGroup } from '@/features/viewMode/itemGroups/itemGroups';
import { useNow } from '@/hooks/useNow';
import { formatBytes } from '@/lib/formatBytes';
import { formatRelativeDate } from '@/lib/formatRelativeDate';

import GroupCount from '../groupCount/GroupCount';
import { groupTitleOf } from '../groupTitle';
import styles from './NodeGrid.module.css';

type NodeGridProps = {
	readonly groups: ReadonlyArray<ItemGroup<DriveItem>>;
	readonly actions: NodeActions;
	readonly selection: Selection | null;
};

type GroupSectionProps = {
	readonly title: string;
	readonly items: ReadonlyArray<DriveItem>;
	readonly actions: NodeActions;
	readonly selection: Selection | null;
};

type KindSectionsProps = {
	readonly items: ReadonlyArray<DriveItem>;
	readonly actions: NodeActions;
	readonly selection: Selection | null;
};

type GridSectionProps = {
	readonly title: string;
	readonly kind: 'folder' | 'file';
	readonly items: ReadonlyArray<DriveItem>;
	readonly actions: NodeActions;
	readonly selection: Selection | null;
};

type TileListProps = {
	readonly kind: 'folder' | 'file';
	readonly items: ReadonlyArray<DriveItem>;
	readonly actions: NodeActions;
	readonly selection: Selection | null;
};

type TileProps = {
	readonly item: DriveItem;
	readonly actions: NodeActions;
	readonly now: Date;
	readonly selection: Selection | null;
};

const ICON_SIZE = 16;
const FOLDER_ICON_SIZE = 18;
const FILE_PREVIEW_ICON_SIZE = 36;

export default function NodeGrid({ groups, actions, selection }: NodeGridProps): ReactElement {
	const { t } = useTranslation();
	const [first] = groups;
	const isUngrouped = groups.length === 1 && first?.label.by === 'none';

	if (isUngrouped) {
		return <KindSections items={first.items} actions={actions} selection={selection} />;
	}

	return (
		<div className={styles.nodeGrid}>
			{groups.map((group) => (
				<GroupSection key={group.key} title={groupTitleOf(group.label, t) ?? ''} items={group.items} actions={actions} selection={selection} />
			))}
		</div>
	);
}

// Folders as compact tiles, files as cards; also the quick access strip of My files.
export function TileList({ kind, items, actions, selection }: TileListProps): ReactElement {
	const now = useNow();

	return (
		<ul className={driveStyles.tileList} data-kind={kind}>
			{items.map((item) => (
				<Tile key={item.node.id} item={item} actions={actions} selection={selection} now={now} />
			))}
		</ul>
	);
}

function KindSections({ items, actions, selection }: KindSectionsProps): ReactElement {
	const { t } = useTranslation();
	const folders = items.filter((item) => item.node.kind === 'folder');
	const files = items.filter((item) => item.node.kind === 'file');

	return (
		<div className={styles.nodeGrid}>
			{folders.length > 0 && (
				<GridSection title={t('folders.sections.folders')} kind="folder" items={folders} actions={actions} selection={selection} />
			)}
			{files.length > 0 && <GridSection title={t('folders.sections.files')} kind="file" items={files} actions={actions} selection={selection} />}
		</div>
	);
}

// A group's own heading over its folders, then its files, without the "Folders" and "Files" headings.
function GroupSection({ title, items, actions, selection }: GroupSectionProps): ReactElement {
	const headingId = useId();
	const folders = items.filter((item) => item.node.kind === 'folder');
	const files = items.filter((item) => item.node.kind === 'file');

	return (
		<section aria-labelledby={headingId} className="grid-section">
			<h2 id={headingId} className={driveStyles.gridHeading}>
				{title}
				<GroupCount count={items.length} />
			</h2>
			<div className={styles.gridGroup}>
				{folders.length > 0 && <TileList kind="folder" items={folders} actions={actions} selection={selection} />}
				{files.length > 0 && <TileList kind="file" items={files} actions={actions} selection={selection} />}
			</div>
		</section>
	);
}

function GridSection({ title, kind, items, actions, selection }: GridSectionProps): ReactElement {
	const headingId = useId();

	return (
		<section aria-labelledby={headingId} className="grid-section">
			<h2 id={headingId} className={driveStyles.gridHeading}>
				{title}
			</h2>
			<TileList kind={kind} items={items} actions={actions} selection={selection} />
		</section>
	);
}

function Tile({ item, actions, selection, now }: TileProps): ReactElement {
	const { t, i18n } = useTranslation();
	const locale = i18n.resolvedLanguage ?? i18n.language;
	const { node } = item;
	const modified = formatRelativeDate(new Date(node.updatedAt), now, locale);
	const isSelected = selection?.isSelected(node.id) === true;
	const isLit = useSpotlight().litId === node.id;
	const dragSource = useItemDragSource(node, selection);
	const dropTarget = useFolderDropTarget(dropFolderOf(node));
	// Only a folder takes dropped items.
	const dropProps = node.kind === 'folder' ? dropTarget : {};
	const details = node.kind === 'file' ? `${formatBytes(node.sizeBytes, locale)} · ${modified}` : modified;

	return (
		<li
			className={driveStyles.tile}
			data-node-id={node.id}
			data-kind={node.kind}
			data-selected={isSelected ? '' : undefined}
			data-spotlight={isLit ? '' : undefined}
			{...dragSource}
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
			{node.kind === 'file' && (
				<div className={driveStyles.tilePreview} data-category={fileCategoryOf(node.name)} aria-hidden="true">
					<Thumbnail file={node} iconSize={FILE_PREVIEW_ICON_SIZE} />
				</div>
			)}
			<div className={driveStyles.tileBody}>
				{node.kind === 'folder' && <NodeIcon kind="folder" name={node.name} size={FOLDER_ICON_SIZE} color={node.color} />}
				<div className={driveStyles.tileText}>
					<ItemName item={item} actions={actions} />
					<span className={styles.tileMeta}>{item.location === null ? details : <LocationLink location={item.location} />}</span>
				</div>
				<Menu
					label={t('folders.actionsLabel', { name: node.name })}
					tooltip={t('folders.actionsLabel', { name: node.name })}
					triggerClassName="button button-quiet button-icon"
					trigger={<MoreHorizontal size={ICON_SIZE} aria-hidden="true" />}
					placement="below-end"
					items={menuItemsOf(node, actions, t)}
				/>
			</div>
		</li>
	);
}
