import type { TFunction } from 'i18next';
import { Link2, MoreHorizontal, Star } from 'lucide-react';
import type { ReactElement, RefObject } from 'react';

import { NODE_KIND, type NodeDto } from '@archeion/shared';

import IconButton from '@/components/ui/IconButton';
import Menu, { type MenuHandle } from '@/components/ui/overlays/menu/Menu';
import { ICON_SIZE } from '@/constants/archeion';
import { menuItemsOf } from '@/features/items/nodeActions';
import { useItemActions } from '@/features/items/nodeActionsContext';
import nodeTableStyles from '@/styles/modules/nodeTable.module.css';

import styles from './ActionsCell.module.css';

type ActionsCellProps = {
	readonly node: NodeDto;
	// The row's right click opens this menu.
	readonly menuRef: RefObject<MenuHandle | null>;
	// From the list: one subscription to the language per list, not one per row.
	readonly t: TFunction;
};

/**
 * A row's actions: share and star at hand, everything else in the menu.
 */
export default function ActionsCell({ node, menuRef, t }: ActionsCellProps): ReactElement {
	const actions = useItemActions();
	const actionsLabel = t('folders.actionsLabel', { name: node.name });

	return (
		<td className={nodeTableStyles.columnActions}>
			<div className={styles.rowActions}>
				<span className={styles.rowQuick} data-starred={node.isStarred ? '' : undefined}>
					{node.kind === NODE_KIND.file && (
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
					ref={menuRef}
					label={actionsLabel}
					tooltip={actionsLabel}
					triggerClassName="button button-quiet button-icon"
					trigger={<MoreHorizontal size={ICON_SIZE.md} aria-hidden="true" />}
					placement="below-end"
					items={() => menuItemsOf(node, actions, t)}
				/>
			</div>
		</td>
	);
}
