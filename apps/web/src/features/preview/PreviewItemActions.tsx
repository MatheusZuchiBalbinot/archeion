import { FolderOpen, Info, Layers, Link2, MoreHorizontal, PencilLine, Star, Trash2 } from 'lucide-react';
import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import type { FileDto } from '@archeion/shared';

import IconButton from '@/components/ui/IconButton';
import Menu, { type MenuItem } from '@/components/ui/overlays/menu/Menu';
import { ICON_SIZE } from '@/constants/archeion';
import type { NodeActions } from '@/features/items/nodeActions';

type PreviewItemActionsProps = {
	readonly file: FileDto;
	readonly actions: NodeActions;
	// Sends the file to the trash and moves the preview on to the next one.
	readonly onTrash: () => void;
	// Closes the preview first (asking about unsaved changes), for what shows behind it.
	readonly onLeave: (then: () => void) => void;
};

/**
 * What the list's menu does to a file, from the preview: deciding about each file while looking at
 * it, without closing, finding its row and opening it again. Rename, share and versions open over
 * the preview and give it back when they close.
 */
export default function PreviewItemActions({ file, actions, onTrash, onLeave }: PreviewItemActionsProps): ReactElement {
	const { t } = useTranslation();
	const moreLabel = t('viewer.moreActions');
	const showInFolder: ReadonlyArray<MenuItem> =
		file.parentId === null
			? []
			: [{ key: 'showInFolder', label: t('folders.showInFolder'), icon: FolderOpen, onSelect: () => actions.onShowInFolder(file) }];
	const items: ReadonlyArray<MenuItem> = [
		{ key: 'details', label: t('details.title'), icon: Info, onSelect: () => onLeave(() => actions.onShowDetails(file)) },
		...showInFolder,
		{ key: 'versions', label: t('folders.versions'), icon: Layers, onSelect: () => actions.onShowVersions(file) },
		{ key: 'rename', label: t('folders.rename'), icon: PencilLine, onSelect: () => actions.onRename(file) },
		{ key: 'trash', label: t('folders.trash'), icon: Trash2, tone: 'danger', onSelect: onTrash },
	];

	return (
		<>
			<IconButton
				label={t('favorites.toggle', { name: file.name })}
				icon={Star}
				isPressed={file.isStarred}
				onClick={() => actions.onToggleStar(file)}
			/>
			<IconButton label={t('shares.share')} icon={Link2} onClick={() => actions.onShare(file)} />
			<Menu
				label={moreLabel}
				tooltip={moreLabel}
				triggerClassName="button button-quiet button-icon"
				trigger={<MoreHorizontal size={ICON_SIZE.md} aria-hidden="true" />}
				placement="below-end"
				items={() => items}
			/>
		</>
	);
}
