import { Download, FileText, Folder } from 'lucide-react';
import { useEffect, useRef, useState, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import { NODE_KIND, type NodeId, type PublicFolderEntry } from '@archeion/shared';

import { describeApiError } from '@/api/describeApiError';
import { downloadFromFolderLink } from '@/api/links/folderLinksApi';
import { useToast } from '@/components/toast/toastContext';
import BusyButton from '@/components/ui/BusyButton';
import InlineStatus from '@/components/ui/feedback/InlineStatus';
import LoadMoreFooter from '@/components/ui/feedback/loadMoreFooter/LoadMoreFooter';
import { ICON_SIZE, STATUS } from '@/constants/archeion';
import { cx } from '@/lib/cx';
import { formatBytes } from '@/lib/formatBytes';
import { localeOf } from '@/lib/locale';
import { navigateTo } from '@/lib/navigation';

import styles from './FolderListing.module.css';
import { useFolderBrowse } from './useFolderBrowse';

type EntryRowProps = {
	readonly entry: PublicFolderEntry;
	readonly sizeLabel: string;
	readonly isDownloading: boolean;
	readonly onOpen: (folderId: NodeId) => void;
	readonly onDownload: (file: PublicFolderEntry) => void;
};

type FolderListingProps = {
	readonly token: string;
	readonly password: string | null;
	readonly onGone: () => void;
};

/**
 * A shared folder opened: where one is, from the shared folder down, and what it holds. Folders open
 * in place; a file downloads through a link signed for a few minutes.
 */
export default function FolderListing({ token, password, onGone }: FolderListingProps): ReactElement {
	const { t, i18n } = useTranslation();
	const { showToast } = useToast();
	const locale = localeOf(i18n);
	const [folderId, setFolderId] = useState<NodeId | null>(null);
	const [downloading, setDownloading] = useState<NodeId | null>(null);
	const headingRef = useRef<HTMLHeadingElement>(null);
	const browse = useFolderBrowse({ token, password, folderId });
	const isGone = browse.status === STATUS.unavailable;

	useEffect(() => {
		if (!isGone) {
			return;
		}

		onGone();
	}, [isGone, onGone]);

	const shownId = browse.status === STATUS.ready ? (browse.path.at(-1)?.id ?? null) : null;
	const hasNavigated = folderId !== null;

	// A folder opened from the list or the path takes the focus at its heading once it shows, as a new
	// page would; the first one leaves it where the page put it.
	useEffect(() => {
		if (!hasNavigated || shownId === null) {
			return;
		}

		headingRef.current?.focus();
	}, [hasNavigated, shownId]);

	async function download(file: PublicFolderEntry): Promise<void> {
		setDownloading(file.id);

		const result = await downloadFromFolderLink(token, file.id, password);

		setDownloading(null);

		if (!result.ok) {
			showToast({ tone: 'error', message: describeApiError(result.error, t) });

			return;
		}

		navigateTo(result.data.download.url);
	}

	if (browse.status === STATUS.failed) {
		return <InlineStatus state={{ status: 'failed', retry: browse.retry }} />;
	}

	if (browse.status !== STATUS.ready) {
		return (
			<p role="status" className="state muted">
				{t('folders.loading')}
			</p>
		);
	}

	const current = browse.path.at(-1);
	const above = browse.path.slice(0, -1);

	return (
		<div className={styles.folderLink}>
			<header>
				<p className="page-eyebrow">{t('folderLinks.public.eyebrow')}</p>
				{above.length > 0 && (
					<nav aria-label={t('folderLinks.public.path')}>
						<ol className={styles.folderLinkPath}>
							{above.map((folder) => (
								<li key={folder.id}>
									<button type="button" className="button button-quiet" onClick={() => setFolderId(folder.id)}>
										{folder.name}
									</button>
								</li>
							))}
						</ol>
					</nav>
				)}
				<h1 ref={headingRef} tabIndex={-1} className="page-title">
					{current?.name}
				</h1>
			</header>
			{browse.items.length === 0 && <p className="muted">{t('folderLinks.public.empty')}</p>}
			{browse.items.length > 0 && (
				<ul className={cx('card', styles.folderLinkItems)} aria-label={t('folderLinks.public.items')}>
					{browse.items.map((item) => (
						<EntryRow
							key={item.id}
							entry={item}
							sizeLabel={sizeLabelOf(item, locale)}
							isDownloading={downloading === item.id}
							onOpen={setFolderId}
							onDownload={(file) => void download(file)}
						/>
					))}
				</ul>
			)}
			{browse.hasMore && <LoadMoreFooter isLoading={browse.isLoadingMore} onLoadMore={browse.loadMore} />}
		</div>
	);
}

function EntryRow({ entry, sizeLabel, isDownloading, onOpen, onDownload }: EntryRowProps): ReactElement {
	const { t } = useTranslation();

	if (entry.kind === NODE_KIND.folder) {
		return (
			<li>
				<Folder size={ICON_SIZE.md} aria-hidden="true" />
				<button type="button" className={cx('button button-quiet', styles.folderLinkName)} onClick={() => onOpen(entry.id)}>
					{entry.name}
				</button>
			</li>
		);
	}

	return (
		<li>
			<FileText size={ICON_SIZE.md} aria-hidden="true" />
			<span className={styles.folderLinkName}>{entry.name}</span>
			<span className={styles.folderLinkSize}>{sizeLabel}</span>
			<BusyButton
				className="button button-secondary"
				isBusy={isDownloading}
				aria-label={t('folderLinks.public.download', { name: entry.name })}
				onClick={() => onDownload(entry)}
			>
				{!isDownloading && <Download size={ICON_SIZE.md} aria-hidden="true" />}
				{t('shares.public.download')}
			</BusyButton>
		</li>
	);
}

function sizeLabelOf(entry: PublicFolderEntry, locale: string): string {
	return entry.kind === NODE_KIND.file ? formatBytes(entry.sizeBytes, locale) : '';
}
