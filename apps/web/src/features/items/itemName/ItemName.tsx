import { Link2, Star } from 'lucide-react';
import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';

import { NODE_KIND } from '@archeion/shared';

import { folderRoute, ICON_SIZE } from '@/constants/archeion';
import { useItemActions } from '@/features/items/nodeActionsContext';

import type { DriveItem } from '../driveItem';

type ItemNameProps = {
	readonly item: DriveItem;
};

export default function ItemName({ item }: ItemNameProps): ReactElement {
	const actions = useItemActions();
	const { t } = useTranslation();
	const { node } = item;

	return (
		<span className="item-name">
			{node.kind === NODE_KIND.folder ? (
				<Link to={folderRoute(node.id)} data-item-name className="node-link">
					{node.name}
				</Link>
			) : (
				<button
					type="button"
					data-item-name
					className="node-link node-button"
					aria-label={t('viewer.openLabel', { name: node.name })}
					onClick={() => actions.onOpen(node)}
				>
					{node.name}
				</button>
			)}
			{node.isStarred && (
				<span className="item-badge" data-badge="star">
					<Star size={ICON_SIZE.xs} aria-hidden="true" />
					<span className="visually-hidden">{t('favorites.badge')}</span>
				</span>
			)}
			{item.sharedUntil !== null && (
				<span className="item-badge" data-badge="shared">
					<Link2 size={ICON_SIZE.xs} aria-hidden="true" />
					<span className="visually-hidden">{t('shares.badge')}</span>
				</span>
			)}
		</span>
	);
}
