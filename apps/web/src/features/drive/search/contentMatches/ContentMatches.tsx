import { useQuery } from '@tanstack/react-query';
import { FileSearch } from 'lucide-react';
import { useId, useState, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import type { ContentMatchDto } from '@archeion/shared';

import { QUERY_KEYS } from '@/api/queryKeys';
import { queryStateOf } from '@/api/queryState';
import { searchContent } from '@/api/viewsApi';
import InlineStatus from '@/components/ui/feedback/InlineStatus';
import searchStyles from '@/features/drive/search/search.module.css';
import NodeDialogs from '@/features/itemDialogs/NodeDialogs';
import { fromLocatedNode } from '@/features/items/driveItem';
import ItemName from '@/features/items/itemName/ItemName';
import LocationLink from '@/features/items/LocationLink';
import type { NodeActions } from '@/features/items/nodeActions';
import NodeIcon from '@/features/items/NodeIcon';
import { useNodeActions, type NodeDialog } from '@/features/items/useNodeActions/useNodeActions';
import { cx } from '@/lib/cx';
import locationLinkStyles from '@/styles/locationLink.module.css';

import HighlightedText from '../HighlightedText';
import styles from './ContentMatches.module.css';

type ContentMatchesProps = {
	readonly text: string;
};

type MatchRowProps = {
	readonly match: ContentMatchDto;
	readonly actions: NodeActions;
};

const ICON_SIZE = 18;

/**
 * Files are read a few seconds after they arrive, so a new one may not show yet.
 */
export default function ContentMatches({ text }: ContentMatchesProps): ReactElement | null {
	const { t } = useTranslation();
	const titleId = useId();
	const [dialog, setDialog] = useState<NodeDialog | null>(null);
	const query = useQuery({ queryKey: QUERY_KEYS.contentSearch(text), queryFn: () => searchContent(text) });
	const state = queryStateOf(query);
	const matches = state.status === 'ready' ? state.data.items : [];
	// No menu here, so nothing asks for the details panel; a name opens its file.
	const actions = useNodeActions({ openDialog: setDialog, showDetails: () => undefined, items: matches.map((match) => match.item.node) });

	// Looking inside files takes a moment longer than the names: say so, and say when it failed.
	if (state.status !== 'ready') {
		return (
			<div className={searchStyles.contentMatches}>
				<InlineStatus state={state} />
			</div>
		);
	}

	if (matches.length === 0) {
		return null;
	}

	return (
		<section className={searchStyles.contentMatches} aria-labelledby={titleId}>
			<h2 id={titleId} className={searchStyles.contentMatchesTitle}>
				<FileSearch size={ICON_SIZE} aria-hidden="true" />
				{t('search.contentTitle', { count: matches.length })}
			</h2>
			<ul className={cx('card', searchStyles.contentMatchList)}>
				{matches.map((match) => (
					<MatchRow key={match.item.node.id} match={match} actions={actions} />
				))}
			</ul>
			<NodeDialogs dialog={dialog} onClose={() => setDialog(null)} />
		</section>
	);
}

function MatchRow({ match, actions }: MatchRowProps): ReactElement {
	const { node, location } = match.item;

	return (
		<li className={searchStyles.contentMatch}>
			<NodeIcon kind={node.kind} name={node.name} size={ICON_SIZE} />
			<div className={searchStyles.contentMatchText}>
				<span className={locationLinkStyles.contentMatchName}>
					<ItemName item={fromLocatedNode(match.item)} actions={actions} />
					<LocationLink location={location} />
				</span>
				<p className={styles.contentMatchSnippet}>
					<HighlightedText parts={match.snippet} />
				</p>
			</div>
		</li>
	);
}
