import { History, Images, Inbox, MoreHorizontal } from 'lucide-react';
import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import Menu, { type MenuItem } from '@/components/ui/overlays/menu/Menu';
import { ICON_SIZE } from '@/constants/archeion';

type FolderMoreActionsProps = {
	readonly onRequestFiles: () => void;
	readonly onRewind: () => void;
	// Null at the root, which is the whole drive and not a folder to share.
	readonly onShareAsAlbum: (() => void) | null;
};

export default function FolderMoreActions({ onRequestFiles, onRewind, onShareAsAlbum }: FolderMoreActionsProps): ReactElement {
	const { t } = useTranslation();
	const label = t('folders.moreActions');
	const albumItems: ReadonlyArray<MenuItem> =
		onShareAsAlbum === null ? [] : [{ key: 'shareAsAlbum', label: t('albums.share'), icon: Images, onSelect: onShareAsAlbum }];
	const items: ReadonlyArray<MenuItem> = [
		{ key: 'requestFiles', label: t('uploadLinks.action'), icon: Inbox, onSelect: onRequestFiles },
		...albumItems,
		{ key: 'rewind', label: t('rewind.action'), icon: History, onSelect: onRewind },
	];

	return (
		<Menu
			label={label}
			tooltip={label}
			triggerClassName="button button-quiet button-icon"
			trigger={<MoreHorizontal size={ICON_SIZE.md} aria-hidden="true" />}
			placement="below-end"
			items={items}
		/>
	);
}
