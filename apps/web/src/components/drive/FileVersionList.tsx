import { Download, RotateCcw, Trash2 } from 'lucide-react';
import { useId, useState, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import type { FileDto, FileVersionDto } from '@archeion/shared';

import ConfirmDialog from '@/components/ui/ConfirmDialog';
import IconButton from '@/components/ui/IconButton';
import { formatBytes } from '@/lib/formatBytes';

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
			{versions.length === 0 ? (
				<p className="details-hint">{t('details.versions.none')}</p>
			) : (
				<ol className="version-list">
					{versions.map((version) => (
						<VersionRow
							key={version.id}
							version={version}
							date={formatDate(version.createdAt)}
							size={formatBytes(version.sizeBytes, locale)}
							onDownload={download}
							onRestore={restore}
							onDelete={setDeleting}
						/>
					))}
				</ol>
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

function VersionRow({ version, date, size, onDownload, onRestore, onDelete }: VersionRowProps): ReactElement {
	const { t } = useTranslation();

	return (
		<li className="version-row">
			<span className="version-text">
				<time dateTime={version.createdAt}>{date}</time>
				<span className="version-size">{size}</span>
			</span>
			<span className="version-actions">
				<IconButton label={t('details.versions.download', { date })} icon={Download} onClick={() => onDownload(version)} />
				<IconButton label={t('details.versions.restore', { date })} icon={RotateCcw} onClick={() => onRestore(version)} />
				<IconButton label={t('details.versions.delete', { date })} icon={Trash2} onClick={() => onDelete(version)} />
			</span>
		</li>
	);
}
