import { Images } from 'lucide-react';
import { useState, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import type { FileDto, PhotoDto } from '@archeion/shared';

import NodeDialogs from '@/components/drive/NodeDialogs';
import StateMessage from '@/components/drive/StateMessage';
import type { NodeDialog } from '@/components/drive/useNodeActions';
import BusyButton from '@/components/ui/BusyButton';
import { groupByMonth } from '@/domain/dayGroups';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';

import PhotoMonth from './components/PhotoMonth';
import { useLoadMoreOnView } from './hooks/useLoadMoreOnView';
import { usePhotos } from './hooks/usePhotos';

const MONTH_FORMAT: Intl.DateTimeFormatOptions = { month: 'long', year: 'numeric' };

/**
 * The drive's images as photos: square tiles month by month, by the date each was taken (from its
 * EXIF) or else uploaded. A tile opens the viewer, which goes through all of them and plays them as
 * a slideshow.
 */
export default function PhotosPage(): ReactElement {
	const { t, i18n } = useTranslation();
	const [dialog, setDialog] = useState<NodeDialog | null>(null);
	const photos = usePhotos();
	const items = photos.status === 'ready' ? photos.photos : [];
	const files = items.map((photo) => photo.item.node).filter(isFile);
	const months = groupByMonth(items, shownDateOf);
	const monthFormat = new Intl.DateTimeFormat(i18n.resolvedLanguage ?? i18n.language, MONTH_FORMAT);
	const canLoadMore = photos.status === 'ready' && photos.hasMore && !photos.isLoadingMore;
	const endRef = useLoadMoreOnView<HTMLDivElement>(canLoadMore, loadMore);

	useDocumentTitle(t('photos.title'));

	function loadMore(): void {
		if (photos.status === 'ready') {
			photos.loadMore();
		}
	}

	function open(file: FileDto): void {
		setDialog({ type: 'preview', files, startIndex: Math.max(0, files.indexOf(file)) });
	}

	return (
		<>
			<div className="page-header">
				<div className="page-heading">
					<p className="page-eyebrow">{t('nav.sections.library')}</p>
					<h1 tabIndex={-1} className="page-title">
						{t('photos.title')}
					</h1>
					<p className="page-desc">{t('photos.description')}</p>
				</div>
			</div>
			{photos.status === 'loading' && (
				<p role="status" className="page-desc">
					{t('folders.loading')}
				</p>
			)}
			{photos.status === 'failed' && (
				<StateMessage tone="alert" title={t('folders.loadFailed')} action={{ label: t('session.retry'), onClick: photos.retry }} />
			)}
			{photos.status === 'ready' && items.length === 0 && <StateMessage icon={Images} title={t('photos.empty')} text={t('photos.emptyHint')} />}
			{photos.status === 'ready' && (
				<div className="photo-months">
					{months.map((month) => (
						<PhotoMonth key={month.key} month={month} title={monthFormat.format(month.date)} onOpen={open} />
					))}
					<div ref={endRef} />
					{photos.hasMore && (
						<div className="list-footer">
							<BusyButton className="button button-secondary" isBusy={photos.isLoadingMore} onClick={photos.loadMore}>
								{t('folders.loadMore')}
							</BusyButton>
						</div>
					)}
				</div>
			)}
			<NodeDialogs dialog={dialog} onClose={() => setDialog(null)} />
		</>
	);
}

function shownDateOf(photo: PhotoDto): Date {
	return new Date(photo.takenAt ?? photo.item.node.createdAt);
}

function isFile(node: PhotoDto['item']['node']): node is FileDto {
	return node.kind === 'file';
}
