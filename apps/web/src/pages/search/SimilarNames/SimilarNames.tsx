import { useQuery } from '@tanstack/react-query';
import { SpellCheck } from 'lucide-react';
import { useId, useState, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import type { LocatedNode } from '@archeion/shared';

import { QUERY_KEYS } from '@/api/queryKeys';
import { searchSimilarNames } from '@/api/viewsApi';
import NodeDialogs from '@/components/nodeDialogs/NodeDialogs/NodeDialogs';
import { fromLocatedNode } from '@/components/nodes/driveItem/driveItem';
import ItemName from '@/components/nodes/ItemName/ItemName';
import LocationLink from '@/components/nodes/LocationLink/LocationLink';
import type { NodeActions } from '@/components/nodes/nodeActions/nodeActions';
import NodeIcon from '@/components/nodes/NodeIcon/NodeIcon';
import { useNodeActions, type NodeDialog } from '@/components/nodes/useNodeActions/useNodeActions';

type SimilarNamesProps = {
	readonly text: string;
};

type SimilarRowProps = {
	readonly item: LocatedNode;
	readonly actions: NodeActions;
};

const ICON_SIZE = 18;

/**
 * Names close to the search that the name search missed: a letter off, a missing accent. Shown
 * only when there are some; a failure leaves the hint out, the results above being what matters.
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
		<section className="content-matches" aria-labelledby={titleId}>
			<h2 id={titleId} className="content-matches-title">
				<SpellCheck size={ICON_SIZE} aria-hidden="true" />
				{t('search.similarTitle')}
			</h2>
			<ul className="card content-match-list">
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
		<li className="content-match">
			<NodeIcon kind={node.kind} name={node.name} size={ICON_SIZE} />
			<div className="content-match-text">
				<span className="content-match-name">
					<ItemName item={fromLocatedNode(item)} actions={actions} />
					<LocationLink location={location} />
				</span>
			</div>
		</li>
	);
}
