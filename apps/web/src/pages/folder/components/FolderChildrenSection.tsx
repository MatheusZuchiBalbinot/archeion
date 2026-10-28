import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import type { FileDto, NodeDto } from '@archeion/shared';

import type { FolderChildren } from '../hooks/useFolderChildren';
import NodeList from './NodeList';

type FolderChildrenSectionProps = {
	readonly listing: FolderChildren;
	readonly onRename: (node: NodeDto) => void;
	readonly onMove: (node: NodeDto) => void;
	readonly onDownload: (file: FileDto) => void;
	readonly onTrash: (node: NodeDto) => void;
	readonly onShare: (file: FileDto) => void;
};

export default function FolderChildrenSection({ listing, onRename, onMove, onDownload, onTrash, onShare }: FolderChildrenSectionProps): ReactElement {
	const { t } = useTranslation();

	if (listing.status === 'loading') {
		return <p role="status">{t('folders.loading')}</p>;
	}

	if (listing.status === 'failed') {
		return (
			<div role="alert">
				<p>{t('folders.loadFailed')}</p>
				<button type="button" className="button" onClick={listing.retry}>
					{t('session.retry')}
				</button>
			</div>
		);
	}

	if (listing.nodes.length === 0) {
		return <p className="muted">{t('folders.empty')}</p>;
	}

	return (
		<>
			<NodeList nodes={listing.nodes} onRename={onRename} onMove={onMove} onDownload={onDownload} onTrash={onTrash} onShare={onShare} />
			{listing.hasMore && (
				<button type="button" className="button button-secondary" disabled={listing.isLoadingMore} onClick={listing.loadMore}>
					{t('folders.loadMore')}
				</button>
			)}
		</>
	);
}
