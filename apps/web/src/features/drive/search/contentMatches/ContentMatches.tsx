import { useQuery } from '@tanstack/react-query';
import type { TFunction } from 'i18next';
import { FileSearch } from 'lucide-react';
import { useId, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import type { ContentMatchDto } from '@archeion/shared';

import { contentSearchQuery, type SearchPlace } from '@/api/drive/viewsApi';
import { queryStateOf } from '@/api/queryState';
import InlineStatus from '@/components/ui/feedback/InlineStatus';
import { ICON_SIZE, STATUS } from '@/constants/archeion';
import searchStyles from '@/features/drive/search/search.module.css';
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

import HighlightedText from '../HighlightedText';
import styles from './ContentMatches.module.css';

type ContentMatchesProps = {
	readonly text: string;
	readonly place: SearchPlace;
};

type MatchRowProps = {
	readonly match: ContentMatchDto;
	// From the list: one subscription to the language per list, not one per row.
	readonly t: TFunction;
};

/**
 * Files are read a few seconds after they arrive, so a new one may not show yet.
 */
export default function ContentMatches({ text, place }: ContentMatchesProps): ReactElement | null {
	const { t } = useTranslation();
	const titleId = useId();
	const query = useQuery(contentSearchQuery(text, place));
	const state = queryStateOf(query);
	const matches = state.status === STATUS.ready ? state.data.items : [];
	// No menu here, so nothing asks for the details panel; a name opens its file.
	const pageItems = matches.map((match) => match.item.node);
	const { dialog, openDialog, closeDialog } = usePageDialog({ items: pageItems, claimsUnowned: false });
	const actions = useNodeActions({ openDialog, showDetails: () => undefined, items: pageItems });

	// Looking inside files takes a moment longer than the names: say so, and say when it failed.
	if (state.status !== STATUS.ready) {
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
		<NodeActionsContext value={actions}>
			<section className={searchStyles.contentMatches} aria-labelledby={titleId}>
				<h2 id={titleId} className={searchStyles.contentMatchesTitle}>
					<FileSearch size={ICON_SIZE.lg} aria-hidden="true" />
					{t('search.contentTitle', { count: matches.length })}
				</h2>
				<ul className={cx('card', searchStyles.contentMatchList)}>
					{matches.map((match) => (
						<MatchRow key={match.item.node.id} match={match} t={t} />
					))}
				</ul>
				<NodeDialogs dialog={dialog} onClose={closeDialog} />
			</section>
		</NodeActionsContext>
	);
}

function MatchRow({ match, t }: MatchRowProps): ReactElement {
	const { node, location } = match.item;

	return (
		<li className={searchStyles.contentMatch}>
			<NodeIcon kind={node.kind} name={node.name} size={ICON_SIZE.lg} />
			<div className={searchStyles.contentMatchText}>
				<span className={locationLinkStyles.contentMatchName}>
					<ItemName item={fromLocatedNode(match.item)} t={t} />
					<LocationLink location={location} t={t} />
				</span>
				<p className={styles.contentMatchSnippet}>
					<HighlightedText parts={match.snippet} />
				</p>
			</div>
		</li>
	);
}
