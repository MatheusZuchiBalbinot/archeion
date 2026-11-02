import { Link2, Star } from 'lucide-react';
import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';

import { folderRoute } from '@/constants/routes';

import type { DriveItem } from '../driveItem/driveItem';
import type { NodeActions } from '../nodeActions/nodeActions';

type ItemNameProps = {
	readonly item: DriveItem;
	readonly actions: NodeActions;
};

const BADGE_SIZE = 13;

/**
 * An item's name, as a way in: a folder's name opens it, a file's name opens its preview. A star and a
 * link follow it when the item is a favorite or shared, with words for screen readers.
 */
export default function ItemName({ item, actions }: ItemNameProps): ReactElement {
	const { t } = useTranslation();
	const { node } = item;

	return (
		<span className="item-name">
			{node.kind === 'folder' ? (
				<Link to={folderRoute(node.id)} className="node-link">
					{node.name}
				</Link>
			) : (
				<button
					type="button"
					className="node-link node-button"
					aria-label={t('viewer.openLabel', { name: node.name })}
					onClick={() => actions.onOpen(node)}
				>
					{node.name}
				</button>
			)}
			{node.isStarred && (
				<span className="item-badge" data-badge="star">
					<Star size={BADGE_SIZE} aria-hidden="true" />
					<span className="visually-hidden">{t('favorites.badge')}</span>
				</span>
			)}
			{item.sharedUntil !== null && (
				<span className="item-badge" data-badge="shared">
					<Link2 size={BADGE_SIZE} aria-hidden="true" />
					<span className="visually-hidden">{t('shares.badge')}</span>
				</span>
			)}
		</span>
	);
}
