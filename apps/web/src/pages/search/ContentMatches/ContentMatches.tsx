import { useQuery } from '@tanstack/react-query';
import { FileSearch } from 'lucide-react';
import { useId, useState, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import type { ContentMatchDto } from '@archeion/shared';

import { QUERY_KEYS } from '@/api/queryKeys';
import { queryStateOf } from '@/api/queryState';
import { searchContent } from '@/api/viewsApi';
import NodeDialogs from '@/components/nodeDialogs/NodeDialogs/NodeDialogs';
import { fromLocatedNode } from '@/components/nodes/driveItem/driveItem';
import ItemName from '@/components/nodes/ItemName/ItemName';
import LocationLink from '@/components/nodes/LocationLink/LocationLink';
import type { NodeActions } from '@/components/nodes/nodeActions/nodeActions';
import NodeIcon from '@/components/nodes/NodeIcon/NodeIcon';
import { useNodeActions, type NodeDialog } from '@/components/nodes/useNodeActions/useNodeActions';
import InlineStatus from '@/components/ui/InlineStatus/InlineStatus';

import HighlightedText from '../HighlightedText/HighlightedText';

type ContentMatchesProps = {
	readonly text: string;
};

type MatchRowProps = {
	readonly match: ContentMatchDto;
	readonly actions: NodeActions;
};

const ICON_SIZE = 18;

/**
 * The files whose text mentions the search, under the name matches: what each says around the
 * words, and a way into it. Files are read a few seconds after they arrive, so a new one may not
 * show yet.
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
			<div className="content-matches">
				<InlineStatus state={state} />
			</div>
		);
	}

	if (matches.length === 0) {
		return null;
	}

	return (
		<section className="content-matches" aria-labelledby={titleId}>
			<h2 id={titleId} className="content-matches-title">
				<FileSearch size={ICON_SIZE} aria-hidden="true" />
				{t('search.contentTitle', { count: matches.length })}
			</h2>
			<ul className="card content-match-list">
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
		<li className="content-match">
			<NodeIcon kind={node.kind} name={node.name} size={ICON_SIZE} />
			<div className="content-match-text">
				<span className="content-match-name">
					<ItemName item={fromLocatedNode(match.item)} actions={actions} />
					<LocationLink location={location} />
				</span>
				<p className="content-match-snippet">
					<HighlightedText parts={match.snippet} />
				</p>
			</div>
		</li>
	);
}
