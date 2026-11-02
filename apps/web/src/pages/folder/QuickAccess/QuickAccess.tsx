import { useQuery } from '@tanstack/react-query';
import { useId, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import type { LocatedNode } from '@archeion/shared';

import { QUERY_KEYS } from '@/api/queryKeys';
import { listRecent } from '@/api/viewsApi';
import { TileList } from '@/components/drive/NodeGrid/NodeGrid';
import type { DriveItem } from '@/components/nodes/driveItem/driveItem';
import type { NodeActions } from '@/components/nodes/nodeActions/nodeActions';

type QuickAccessProps = {
	readonly actions: NodeActions;
};

// One row of cards on a wide screen: the files most likely to be opened next.
const QUICK_ACCESS_SIZE = 4;

/**
 * The files worked on last, on top of My files, so the usual next step is one click away.
 * Nothing shows until there is something to show.
 */
export default function QuickAccess({ actions }: QuickAccessProps): ReactElement | null {
	const { t } = useTranslation();
	const headingId = useId();
	const { data } = useQuery({ queryKey: QUERY_KEYS.recent(QUICK_ACCESS_SIZE), queryFn: () => listRecent(null, QUICK_ACCESS_SIZE) });
	const items = data?.ok === true ? data.data.items.map(toQuickAccessItem) : [];
	const isLoading = data === undefined;

	if (!isLoading && items.length === 0) {
		return null;
	}

	return (
		<section aria-labelledby={headingId} className="quick-access">
			<h2 id={headingId} className="grid-heading">
				{t('quickAccess.title')}
			</h2>
			{isLoading ? <SkeletonTiles /> : <TileList kind="file" items={items} actions={actions} selection={null} />}
		</section>
	);
}

// Without the folder: the same one would often repeat on every card, and the size and the age say
// more about which file is which. The folder is a click away, in the details panel.
function toQuickAccessItem(located: LocatedNode): DriveItem {
	return { node: located.node, location: null, sharedUntil: located.sharedUntil };
}

// The row the cards will fill, held while they load so the list below does not jump when they come.
function SkeletonTiles(): ReactElement {
	return (
		<ul className="tile-list" data-kind="file" aria-hidden="true">
			{Array.from({ length: QUICK_ACCESS_SIZE }, (_, index) => (
				<li key={index} className="tile tile-skeleton">
					<div className="tile-preview" />
					<div className="tile-body">
						<span className="loading-bar" />
						<span className="loading-bar loading-bar-short" />
					</div>
				</li>
			))}
		</ul>
	);
}
