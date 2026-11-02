import { MoreHorizontal } from 'lucide-react';
import { useId, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import { fileCategoryOf } from '@archeion/shared';

import { useFolderDropTarget } from '@/components/drag/useFolderDropTarget/useFolderDropTarget';
import { useItemDragSource } from '@/components/drag/useItemDragSource/useItemDragSource';
import type { DriveItem } from '@/components/nodes/driveItem/driveItem';
import ItemName from '@/components/nodes/ItemName/ItemName';
import LocationLink from '@/components/nodes/LocationLink/LocationLink';
import { menuItemsOf, type NodeActions } from '@/components/nodes/nodeActions/nodeActions';
import NodeIcon from '@/components/nodes/NodeIcon/NodeIcon';
import Thumbnail from '@/components/nodes/Thumbnail/Thumbnail';
import { changeSelection, type Selection } from '@/components/selection/useSelection/useSelection';
import { useSpotlight } from '@/components/spotlight/spotlightContext/spotlightContext';
import Menu from '@/components/ui/Menu/Menu';
import { dropFolderOf } from '@/domain/folders/folderDrop';
import type { ItemGroup } from '@/domain/items/itemGroups';
import { useNow } from '@/hooks/useNow';
import { formatBytes } from '@/lib/formatBytes';
import { formatRelativeDate } from '@/lib/formatRelativeDate';

import GroupCount from '../GroupCount/GroupCount';
import { groupTitleOf } from '../groupTitle/groupTitle';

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

/**
 * The grid view: folders as compact tiles on top, files as cards below, each under its own heading,
 * as the drives people already know lay them out. Grouped, each group gets a heading and its folders
 * and files below it.
 */
export default function NodeGrid({ groups, actions, selection }: NodeGridProps): ReactElement {
	const { t } = useTranslation();
	const [first] = groups;
	const isUngrouped = groups.length === 1 && first?.label.by === 'none';

	if (isUngrouped) {
		return <KindSections items={first.items} actions={actions} selection={selection} />;
	}

	return (
		<div className="node-grid">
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
		<ul className="tile-list" data-kind={kind}>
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
		<div className="node-grid">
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
			<h2 id={headingId} className="grid-heading">
				{title}
				<GroupCount count={items.length} />
			</h2>
			<div className="grid-group">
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
			<h2 id={headingId} className="grid-heading">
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
			className="tile"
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
					className="tile-select"
					aria-label={t('bulk.select', { name: node.name })}
					checked={isSelected}
					onChange={(event) => changeSelection(event, node, selection)}
				/>
			)}
			{node.kind === 'file' && (
				<div className="tile-preview" data-category={fileCategoryOf(node.name)} aria-hidden="true">
					<Thumbnail file={node} iconSize={FILE_PREVIEW_ICON_SIZE} />
				</div>
			)}
			<div className="tile-body">
				{node.kind === 'folder' && <NodeIcon kind="folder" name={node.name} size={FOLDER_ICON_SIZE} color={node.color} />}
				<div className="tile-text">
					<ItemName item={item} actions={actions} />
					<span className="tile-meta">{item.location === null ? details : <LocationLink location={item.location} />}</span>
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
