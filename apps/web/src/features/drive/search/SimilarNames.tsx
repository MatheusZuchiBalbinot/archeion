import { useQuery } from '@tanstack/react-query';
import { SpellCheck } from 'lucide-react';
import { useId, useState, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import type { LocatedNode } from '@archeion/shared';

import { QUERY_KEYS } from '@/api/queryKeys';
import { searchSimilarNames } from '@/api/viewsApi';
import NodeDialogs from '@/features/itemDialogs/NodeDialogs';
import { fromLocatedNode } from '@/features/items/driveItem';
import ItemName from '@/features/items/itemName/ItemName';
import LocationLink from '@/features/items/LocationLink';
import type { NodeActions } from '@/features/items/nodeActions';
import NodeIcon from '@/features/items/NodeIcon';
import { useNodeActions, type NodeDialog } from '@/features/items/useNodeActions/useNodeActions';
import { cx } from '@/lib/cx';
import locationLinkStyles from '@/styles/locationLink.module.css';

import searchStyles from './search.module.css';

type SimilarNamesProps = {
	readonly text: string;
};

type SimilarRowProps = {
	readonly item: LocatedNode;
	readonly actions: NodeActions;
};

const ICON_SIZE = 18;

/**
 * A failure leaves the hint out: the results above are what matters.
 */
export default function SimilarNames({ text }: SimilarNamesProps): ReactElement | null {
	const { t } = useTranslation();
	const titleId = useId();
	const [dialog, setDialog] = useState<NodeDialog | null>(null);
	const { data } = useQuery({ queryKey: QUERY_KEYS.similarNames(text), queryFn: () => searchSimilarNames(text) });
	const items = data?.ok === true ? data.data.items : [];
	// No menu here, so nothing asks for the details panel; a name opens its file or folder.
	const actions = useNodeActions({ openDialog: setDialog, showDetails: () => undefined, items: items.map((item) => item.node) });

	if (items.length === 0) {
		return null;
	}

	return (
		<section className={searchStyles.contentMatches} aria-labelledby={titleId}>
			<h2 id={titleId} className={searchStyles.contentMatchesTitle}>
				<SpellCheck size={ICON_SIZE} aria-hidden="true" />
				{t('search.similarTitle')}
			</h2>
			<ul className={cx('card', searchStyles.contentMatchList)}>
				{items.map((item) => (
					<SimilarRow key={item.node.id} item={item} actions={actions} />
				))}
			</ul>
			<NodeDialogs dialog={dialog} onClose={() => setDialog(null)} />
		</section>
	);
}

function SimilarRow({ item, actions }: SimilarRowProps): ReactElement {
	const { node, location } = item;

	return (
		<li className={searchStyles.contentMatch}>
			<NodeIcon kind={node.kind} name={node.name} size={ICON_SIZE} />
			<div className={searchStyles.contentMatchText}>
				<span className={locationLinkStyles.contentMatchName}>
					<ItemName item={fromLocatedNode(item)} actions={actions} />
					<LocationLink location={location} />
				</span>
			</div>
		</li>
	);
}
