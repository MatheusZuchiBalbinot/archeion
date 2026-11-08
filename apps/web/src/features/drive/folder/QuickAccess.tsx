import { useQuery } from '@tanstack/react-query';
import { useId, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import type { LocatedNode } from '@archeion/shared';

import { recentQuery } from '@/api/drive/viewsApi';
import driveStyles from '@/features/drive/drive.module.css';
import type { DriveItem } from '@/features/items/driveItem';
import { cx } from '@/lib/cx';

import { TileList } from '../nodeGrid/NodeGrid';

type QuickAccessProps = {};

// One row of cards on a wide screen: the files most likely to be opened next.
const QUICK_ACCESS_SIZE = 4;

export default function QuickAccess(_props: QuickAccessProps): ReactElement | null {
	const { t } = useTranslation();
	const headingId = useId();
	const { data } = useQuery(recentQuery(QUICK_ACCESS_SIZE));
	const items = data?.ok === true ? data.data.items.map(toQuickAccessItem) : [];
	const isLoading = data === undefined;

	if (!isLoading && items.length === 0) {
		return null;
	}

	return (
		<section aria-labelledby={headingId} className={driveStyles.quickAccess}>
			<h2 id={headingId} className={driveStyles.gridHeading}>
				{t('quickAccess.title')}
			</h2>
			{isLoading ? <SkeletonTiles /> : <TileList kind="file" items={items} />}
		</section>
	);
}

// Without the folder: the same one would often repeat on every card, and the size and the age say
// more about which file is which. The folder is a click away, in the details panel.
function toQuickAccessItem(located: LocatedNode): DriveItem {
	return { node: located.node, location: null, sharedUntil: located.sharedUntil, childCount: null };
}

// The row the cards will fill, held while they load so the list below does not jump when they come.
function SkeletonTiles(): ReactElement {
	return (
		<ul className={driveStyles.tileList} data-kind="file" aria-hidden="true">
			{Array.from({ length: QUICK_ACCESS_SIZE }, (_, index) => (
				<li key={index} className={cx(driveStyles.tile, driveStyles.tileSkeleton)}>
					<div className={driveStyles.tilePreview} />
					<div className={driveStyles.tileBody}>
						<span className="loading-bar" />
						<span className="loading-bar loading-bar-short" />
					</div>
				</li>
			))}
		</ul>
	);
}
