import { useQuery } from '@tanstack/react-query';
import type { TFunction } from 'i18next';
import { SpellCheck } from 'lucide-react';
import { useId, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import type { LocatedNode } from '@archeion/shared';

import { similarNamesQuery } from '@/api/drive/viewsApi';
import { ICON_SIZE } from '@/constants/archeion';
import NodeDialogs from '@/features/itemDialogs/nodeDialogs/NodeDialogs';
import { fromLocatedNode } from '@/features/items/driveItem';
import ItemName from '@/features/items/itemName/ItemName';
import LocationLink from '@/features/items/LocationLink';
import { NodeActionsContext } from '@/features/items/nodeActionsContext';
import NodeIcon from '@/features/items/NodeIcon';
import { useNodeActions } from '@/features/items/useNodeActions/useNodeActions';
import { usePageDialog } from '@/features/items/useNodeActions/usePageDialog';
import { cx } from '@/lib/cx';
import locationLinkStyles from '@/styles/modules/locationLink.module.css';

import searchStyles from './search.module.css';

type SimilarNamesProps = {
	readonly text: string;
};

type SimilarRowProps = {
	readonly item: LocatedNode;
	// From the list: one subscription to the language per list, not one per row.
	readonly t: TFunction;
};

/**
 * A failure leaves the hint out: the results above are what matters.
 */
export default function SimilarNames({ text }: SimilarNamesProps): ReactElement | null {
	const { t } = useTranslation();
	const titleId = useId();
	const { data } = useQuery(similarNamesQuery(text));
	const items = data?.ok === true ? data.data.items : [];
	// No menu here, so nothing asks for the details panel; a name opens its file or folder.
	const pageItems = items.map((item) => item.node);
	const { dialog, openDialog, closeDialog } = usePageDialog({ items: pageItems, claimsUnowned: false });
	const actions = useNodeActions({ openDialog, showDetails: () => undefined, items: pageItems });

	if (items.length === 0) {
		return null;
	}

	return (
		<NodeActionsContext value={actions}>
			<section className={searchStyles.contentMatches} aria-labelledby={titleId}>
				<h2 id={titleId} className={searchStyles.contentMatchesTitle}>
					<SpellCheck size={ICON_SIZE.lg} aria-hidden="true" />
					{t('search.similarTitle')}
				</h2>
				<ul className={cx('card', searchStyles.contentMatchList)}>
					{items.map((item) => (
						<SimilarRow key={item.node.id} item={item} t={t} />
					))}
				</ul>
				<NodeDialogs dialog={dialog} onClose={closeDialog} />
			</section>
		</NodeActionsContext>
	);
}

function SimilarRow({ item, t }: SimilarRowProps): ReactElement {
	const { node, location } = item;

	return (
		<li className={searchStyles.contentMatch}>
			<NodeIcon kind={node.kind} name={node.name} size={ICON_SIZE.lg} />
			<div className={searchStyles.contentMatchText}>
				<span className={locationLinkStyles.contentMatchName}>
					<ItemName item={fromLocatedNode(item)} t={t} />
					<LocationLink location={location} t={t} />
				</span>
			</div>
		</li>
	);
}
