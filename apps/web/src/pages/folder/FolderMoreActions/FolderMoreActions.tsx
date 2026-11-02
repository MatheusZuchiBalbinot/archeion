import { History, Inbox, MoreHorizontal } from 'lucide-react';
import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import Menu, { type MenuItem } from '@/components/ui/Menu/Menu';

type FolderMoreActionsProps = {
	readonly onRequestFiles: () => void;
	readonly onRewind: () => void;
};

const ICON_SIZE = 16;

/**
 * What the open folder can do beyond its list, in one menu at the end of its header, so the next
 * action finds a place without one more icon in a row.
 */
export default function FolderMoreActions({ onRequestFiles, onRewind }: FolderMoreActionsProps): ReactElement {
	const { t } = useTranslation();
	const label = t('folders.moreActions');
	const items: ReadonlyArray<MenuItem> = [
		{ key: 'requestFiles', label: t('uploadLinks.action'), icon: Inbox, onSelect: onRequestFiles },
		{ key: 'rewind', label: t('rewind.action'), icon: History, onSelect: onRewind },
	];

	return (
		<Menu
			label={label}
			tooltip={label}
			triggerClassName="button button-quiet button-icon"
			trigger={<MoreHorizontal size={ICON_SIZE} aria-hidden="true" />}
			placement="below-end"
			items={items}
		/>
	);
}
