import { FolderOpen, TriangleAlert } from 'lucide-react';
import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import type { FolderChildren } from '../hooks/useFolderChildren';
import NodeList, { type NodeActions } from './NodeList';

type FolderChildrenSectionProps = {
	readonly caption: string;
	readonly listing: FolderChildren;
	readonly actions: NodeActions;
};

const STATE_ICON_SIZE = 22;

export default function FolderChildrenSection({ caption, listing, actions }: FolderChildrenSectionProps): ReactElement {
	const { t } = useTranslation();

	if (listing.status === 'loading') {
		return (
			<p role="status" className="state muted">
				{t('folders.loading')}
			</p>
		);
	}

	if (listing.status === 'failed') {
		return (
			<div role="alert" className="state">
				<span className="state-icon">
					<TriangleAlert size={STATE_ICON_SIZE} aria-hidden="true" />
				</span>
				<p className="state-title">{t('folders.loadFailed')}</p>
				<button type="button" className="button button-secondary" onClick={listing.retry}>
					{t('session.retry')}
				</button>
			</div>
		);
	}

	if (listing.nodes.length === 0) {
		return (
			<div className="state">
				<span className="state-icon">
					<FolderOpen size={STATE_ICON_SIZE} aria-hidden="true" />
				</span>
				<p className="state-title">{t('folders.empty')}</p>
				<p className="state-text">{t('folders.emptyHint')}</p>
			</div>
		);
	}

	return (
		<>
			<NodeList caption={caption} nodes={listing.nodes} actions={actions} />
			{listing.hasMore && (
				<div className="list-footer">
					<button type="button" className="button button-secondary" disabled={listing.isLoadingMore} onClick={listing.loadMore}>
						{t('folders.loadMore')}
					</button>
				</div>
			)}
		</>
	);
}
