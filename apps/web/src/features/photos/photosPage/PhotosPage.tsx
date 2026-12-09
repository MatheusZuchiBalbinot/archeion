import { Images } from 'lucide-react';
import { type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import { NODE_KIND, type FileDto, type PhotoDto } from '@archeion/shared';

import LoadingRows from '@/components/ui/feedback/loadingRows/LoadingRows';
import LoadMoreFooter from '@/components/ui/feedback/loadMoreFooter/LoadMoreFooter';
import StateMessage from '@/components/ui/feedback/stateMessage/StateMessage';
import PageHeader from '@/components/ui/pageHeader/PageHeader';
import { PHOTO_GROUPING, STATUS } from '@/constants/archeion';
import DetailsPanel from '@/features/details/detailsPanel/DetailsPanel';
import { pickDetailsSubject } from '@/features/details/detailsSubject/detailsSubject';
import DetailsToggle from '@/features/details/DetailsToggle';
import { useDetailsPanel } from '@/features/details/useDetailsPanel';
import NodeDialogs from '@/features/itemDialogs/nodeDialogs/NodeDialogs';
import { fromLocatedNode } from '@/features/items/driveItem';
import { NodeActionsContext } from '@/features/items/nodeActionsContext';
import { useNodeActions } from '@/features/items/useNodeActions/useNodeActions';
import { usePageDialog } from '@/features/items/useNodeActions/usePageDialog';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { useEscapeKey } from '@/hooks/useEscapeKey';
import { assertUnreachable } from '@/lib/assertUnreachable';
import { cameraClockOf } from '@/lib/cameraClock';
import { dateTimeFormat, localeOf } from '@/lib/locale';

import { groupByDay, groupByMonth, groupByYear, type DayGroup } from '../dayGroups/dayGroups';
import PhotoGroup from '../photoGroup/PhotoGroup';
import PhotosToolbar from '../PhotosToolbar';
import type { PhotoGrouping } from '../photoView';
import { usePhotoView } from '../usePhotoView';
import styles from './PhotosPage.module.css';
import { useLoadMoreOnView } from './useLoadMoreOnView';
import { usePhotos } from './usePhotos';

const TITLE_FORMATS: Readonly<Record<PhotoGrouping, Intl.DateTimeFormatOptions>> = {
	day: { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' },
	month: { month: 'long', year: 'numeric' },
	year: { year: 'numeric' },
};
const CAPTION_FORMAT: Intl.DateTimeFormatOptions = { dateStyle: 'medium' };
// What the first screen shows of the newest group on a phone (two rows of four on a tablet).
const ABOVE_THE_FOLD_PHOTOS = 8;

export default function PhotosPage(): ReactElement {
	const { t, i18n } = useTranslation();
	const locale = localeOf(i18n);
	const view = usePhotoView();
	const details = useDetailsPanel();
	const photos = usePhotos();
	const items = photos.status === STATUS.ready ? photos.items : [];
	const files = items.map((photo) => photo.item.node).filter(isFile);
	const { dialog, openDialog, closeDialog } = usePageDialog({ items: files, claimsUnowned: true });
	const actions = useNodeActions({ openDialog, showDetails: details.show, items: files });
	const detailsItems = items.map((photo) => fromLocatedNode(photo.item));
	const detailsSubject = pickDetailsSubject({
		pickedId: details.pickedId,
		selected: [],
		items: detailsItems,
		fallback: null,
	});
	const groups = groupsOf(items, view.grouping);
	const titleFormat = dateTimeFormat(locale, TITLE_FORMATS[view.grouping]);
	const captionFormat = dateTimeFormat(locale, CAPTION_FORMAT);
	const canLoadMore = photos.status === STATUS.ready && photos.hasMore && !photos.isLoadingMore;
	const endRef = useLoadMoreOnView<HTMLDivElement>(canLoadMore, loadMore);

	useDocumentTitle(t('photos.title'));
	useEscapeKey(details.isOpen && dialog === null, details.close);

	function loadMore(): void {
		if (photos.status === STATUS.ready) {
			photos.loadMore();
		}
	}

	function open(file: FileDto): void {
		openDialog({ type: 'preview', files, startIndex: Math.max(0, files.indexOf(file)), isEditing: false });
	}

	return (
		<NodeActionsContext value={actions}>
			<>
				<PageHeader
					eyebrow={t('nav.sections.library')}
					title={t('photos.title')}
					description={t('photos.description')}
					actions={
						<>
							<PhotosToolbar view={view} />
							<DetailsToggle details={details} />
						</>
					}
				/>
				<div className="page-body" data-details={details.isOpen ? '' : undefined}>
					<div>
						{photos.status === STATUS.loading && <LoadingRows />}
						{photos.status === STATUS.failed && (
							<StateMessage
								tone="alert"
								title={t('states.loadFailed')}
								text={t('states.loadFailedHint')}
								action={{ label: t('session.retry'), onClick: photos.retry }}
							/>
						)}
						{photos.status === STATUS.ready && items.length === 0 && (
							<StateMessage icon={Images} title={t('photos.empty')} text={t('photos.emptyHint')} />
						)}
						{photos.status === STATUS.ready && (
							<div className={styles.photoMonths}>
								{groups.map((group, groupIndex) => (
									<PhotoGroup
										key={group.key}
										priorityCount={groupIndex === 0 ? ABOVE_THE_FOLD_PHOTOS : 0}
										group={group}
										title={titleFormat.format(group.date)}
										layout={view.layout}
										size={view.size}
										dateFormat={captionFormat}
										onOpen={open}
									/>
								))}
								<div ref={endRef} />
								{photos.hasMore && <LoadMoreFooter isLoading={photos.isLoadingMore} onLoadMore={photos.loadMore} />}
							</div>
						)}
					</div>
					{details.isOpen && <DetailsPanel subject={detailsSubject} onClose={details.close} />}
				</div>
				<NodeDialogs dialog={dialog} onClose={closeDialog} />
			</>
		</NodeActionsContext>
	);
}

function groupsOf(photos: ReadonlyArray<PhotoDto>, grouping: PhotoGrouping): ReadonlyArray<DayGroup<PhotoDto>> {
	switch (grouping) {
		case PHOTO_GROUPING.day:
			return groupByDay(photos, shownDateOf);
		case PHOTO_GROUPING.month:
			return groupByMonth(photos, shownDateOf);
		case PHOTO_GROUPING.year:
			return groupByYear(photos, shownDateOf);
		default:
			return assertUnreachable(grouping);
	}
}

// The camera's clock when the photo has one; else when it arrived, an instant shown in the browser's zone.
function shownDateOf(photo: PhotoDto): Date {
	return photo.takenAt === null ? new Date(photo.item.node.createdAt) : cameraClockOf(photo.takenAt);
}

function isFile(node: PhotoDto['item']['node']): node is FileDto {
	return node.kind === NODE_KIND.file;
}
