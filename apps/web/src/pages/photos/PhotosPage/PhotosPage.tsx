import { Images } from 'lucide-react';
import { useState, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import type { FileDto, PhotoDto } from '@archeion/shared';

import DetailsPanel from '@/components/details/DetailsPanel/DetailsPanel';
import { pickDetailsSubject } from '@/components/details/detailsSubject/detailsSubject';
import DetailsToggle from '@/components/details/DetailsToggle/DetailsToggle';
import { useDetailsPanel } from '@/components/details/useDetailsPanel/useDetailsPanel';
import NodeDialogs from '@/components/nodeDialogs/NodeDialogs/NodeDialogs';
import { fromLocatedNode } from '@/components/nodes/driveItem/driveItem';
import { useNodeActions, type NodeDialog } from '@/components/nodes/useNodeActions/useNodeActions';
import BusyButton from '@/components/ui/BusyButton/BusyButton';
import LoadingRows from '@/components/ui/LoadingRows/LoadingRows';
import StateMessage from '@/components/ui/StateMessage/StateMessage';
import { groupByDay, groupByMonth, groupByYear, type DayGroup } from '@/domain/items/dayGroups';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { useEscapeKey } from '@/hooks/useEscapeKey';
import { assertUnreachable } from '@/lib/assertUnreachable';

import PhotoGroup from '../PhotoGroup/PhotoGroup';
import PhotosToolbar from '../PhotosToolbar/PhotosToolbar';
import type { PhotoGrouping } from '../photoView/photoView';
import { usePhotoView } from '../usePhotoView/usePhotoView';
import { useLoadMoreOnView } from './useLoadMoreOnView';
import { usePhotos } from './usePhotos';

const TITLE_FORMATS: Readonly<Record<PhotoGrouping, Intl.DateTimeFormatOptions>> = {
	day: { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' },
	month: { month: 'long', year: 'numeric' },
	year: { year: 'numeric' },
};
const CAPTION_FORMAT: Intl.DateTimeFormatOptions = { dateStyle: 'medium' };

/**
 * The drive's images as photos, by the date each was taken (from its EXIF) or else uploaded:
 * grouped by day, month or year, cropped to squares or whole, small to large. A photo opens the
 * viewer, which goes through all of them and plays them as a slideshow; its "i" shows its details.
 */
export default function PhotosPage(): ReactElement {
	const { t, i18n } = useTranslation();
	const locale = i18n.resolvedLanguage ?? i18n.language;
	const [dialog, setDialog] = useState<NodeDialog | null>(null);
	const view = usePhotoView();
	const details = useDetailsPanel();
	const photos = usePhotos();
	const items = photos.status === 'ready' ? photos.photos : [];
	const files = items.map((photo) => photo.item.node).filter(isFile);
	const actions = useNodeActions({ openDialog: setDialog, showDetails: details.show, items: files });
	const detailsItems = items.map((photo) => fromLocatedNode(photo.item));
	const detailsSubject = pickDetailsSubject({ pickedId: details.pickedId, selected: [], items: detailsItems, fallback: null });
	const groups = groupsOf(items, view.grouping);
	const titleFormat = new Intl.DateTimeFormat(locale, TITLE_FORMATS[view.grouping]);
	const captionFormat = new Intl.DateTimeFormat(locale, CAPTION_FORMAT);
	const canLoadMore = photos.status === 'ready' && photos.hasMore && !photos.isLoadingMore;
	const endRef = useLoadMoreOnView<HTMLDivElement>(canLoadMore, loadMore);

	useDocumentTitle(t('photos.title'));
	useEscapeKey(details.isOpen && dialog === null, details.close);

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
				<div className="page-actions">
					<PhotosToolbar view={view} />
					<DetailsToggle details={details} />
				</div>
			</div>
			<div className="page-body" data-details={details.isOpen ? '' : undefined}>
				<div>
					{photos.status === 'loading' && <LoadingRows />}
					{photos.status === 'failed' && (
						<StateMessage
							tone="alert"
							title={t('states.loadFailed')}
							text={t('states.loadFailedHint')}
							action={{ label: t('session.retry'), onClick: photos.retry }}
						/>
					)}
					{photos.status === 'ready' && items.length === 0 && <StateMessage icon={Images} title={t('photos.empty')} text={t('photos.emptyHint')} />}
					{photos.status === 'ready' && (
						<div className="photo-months">
							{groups.map((group) => (
								<PhotoGroup
									key={group.key}
									group={group}
									title={titleFormat.format(group.date)}
									layout={view.layout}
									size={view.size}
									dateFormat={captionFormat}
									onOpen={open}
									actions={actions}
								/>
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
				</div>
				{details.isOpen && <DetailsPanel subject={detailsSubject} actions={actions} onClose={details.close} />}
			</div>
			<NodeDialogs dialog={dialog} onClose={() => setDialog(null)} />
		</>
	);
}

function groupsOf(photos: ReadonlyArray<PhotoDto>, grouping: PhotoGrouping): ReadonlyArray<DayGroup<PhotoDto>> {
	switch (grouping) {
		case 'day':
			return groupByDay(photos, shownDateOf);
		case 'month':
			return groupByMonth(photos, shownDateOf);
		case 'year':
			return groupByYear(photos, shownDateOf);
		default:
			return assertUnreachable(grouping);
	}
}

function shownDateOf(photo: PhotoDto): Date {
	return new Date(photo.takenAt ?? photo.item.node.createdAt);
}

function isFile(node: PhotoDto['item']['node']): node is FileDto {
	return node.kind === 'file';
}
