import { Download, GitCompare, RotateCcw, Trash2 } from 'lucide-react';
import { useId, useState, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import type { FileDto, FileVersionDto } from '@archeion/shared';

import ConfirmDialog from '@/components/ui/ConfirmDialog/ConfirmDialog';
import IconButton from '@/components/ui/IconButton/IconButton';
import InlineStatus from '@/components/ui/InlineStatus/InlineStatus';
import { previewKindOf } from '@/domain/preview/previewKind';
import { formatBytes } from '@/lib/formatBytes';

import VersionDiffDialog from '../VersionDiffDialog/VersionDiffDialog';
import { useFileVersions } from './useFileVersions';

type FileVersionListProps = {
	readonly file: FileDto;
};

type VersionRowProps = {
	readonly version: FileVersionDto;
	readonly date: string;
	readonly size: string;
	readonly onDownload: (version: FileVersionDto) => void;
	readonly onRestore: (version: FileVersionDto) => void;
	readonly onDelete: (version: FileVersionDto) => void;
	// Only for text: the other kinds have no lines to compare.
	readonly onCompare: ((version: FileVersionDto) => void) | null;
};

/**
 * The earlier contents of a file, newest first, in the details panel: each one can be downloaded,
 * made the current content again (the current one is kept as a version), or deleted for good.
 */
export default function FileVersionList({ file }: FileVersionListProps): ReactElement {
	const { t, i18n } = useTranslation();
	const headingId = useId();
	const locale = i18n.resolvedLanguage ?? i18n.language;
	const dateFormat = new Intl.DateTimeFormat(locale, { dateStyle: 'short', timeStyle: 'short' });
	const formatDate = (iso: string): string => dateFormat.format(new Date(iso));
	const { versions, download, restore, remove } = useFileVersions(file, formatDate);
	const [deleting, setDeleting] = useState<FileVersionDto | null>(null);
	const [comparing, setComparing] = useState<FileVersionDto | null>(null);
	const kind = previewKindOf(file.name);
	const isText = kind === 'text' || kind === 'markdown' || kind === 'csv';

	async function confirmDelete(): Promise<void> {
		if (deleting === null) {
			return;
		}

		await remove(deleting);
		setDeleting(null);
	}

	return (
		<section className="details-sharing" aria-labelledby={headingId}>
			<h3 id={headingId} className="details-subtitle">
				{t('details.versions.title')}
			</h3>
			{versions.status !== 'ready' && <InlineStatus state={versions} />}
			{versions.status === 'ready' && versions.data.items.length === 0 && <p className="details-hint">{t('details.versions.none')}</p>}
			{versions.status === 'ready' && versions.data.items.length > 0 && (
				<ol className="version-list">
					{versions.data.items.map((version) => (
						<VersionRow
							key={version.id}
							version={version}
							date={formatDate(version.createdAt)}
							size={formatBytes(version.sizeBytes, locale)}
							onDownload={download}
							onRestore={restore}
							onDelete={setDeleting}
							onCompare={isText ? setComparing : null}
						/>
					))}
				</ol>
			)}
			{comparing !== null && (
				<VersionDiffDialog file={file} version={comparing} versionDate={formatDate(comparing.createdAt)} onClose={() => setComparing(null)} />
			)}
			{deleting !== null && (
				<ConfirmDialog
					title={t('details.versions.confirmTitle')}
					confirmLabel={t('details.versions.confirm')}
					onConfirm={confirmDelete}
					onClose={() => setDeleting(null)}
				>
					<p>{t('details.versions.confirmText', { date: formatDate(deleting.createdAt), name: file.name })}</p>
				</ConfirmDialog>
			)}
		</section>
	);
}

function VersionRow({ version, date, size, onDownload, onRestore, onDelete, onCompare }: VersionRowProps): ReactElement {
	const { t } = useTranslation();

	return (
		<li className="version-row">
			<span className="version-text">
				<time dateTime={version.createdAt}>{date}</time>
				<span className="version-size">{size}</span>
			</span>
			<span className="version-actions">
				{onCompare !== null && <IconButton label={t('details.versions.compare', { date })} icon={GitCompare} onClick={() => onCompare(version)} />}
				<IconButton label={t('details.versions.download', { date })} icon={Download} onClick={() => onDownload(version)} />
				<IconButton label={t('details.versions.restore', { date })} icon={RotateCcw} onClick={() => onRestore(version)} />
				<IconButton label={t('details.versions.delete', { date })} icon={Trash2} onClick={() => onDelete(version)} />
			</span>
		</li>
	);
}
