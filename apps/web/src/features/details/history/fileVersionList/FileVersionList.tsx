import { Download, GitCompare, RotateCcw, Trash2 } from 'lucide-react';
import { useId, useState, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import type { FileDto, FileVersionDto } from '@archeion/shared';

import QueryList from '@/components/ui/feedback/QueryList';
import IconButton from '@/components/ui/IconButton';
import ConfirmDialog from '@/components/ui/overlays/confirmDialog/ConfirmDialog';
import detailsStyles from '@/features/details/details.module.css';
import { previewKindOf } from '@/features/preview/domain/previewKind/previewKind';
import { formatBytes } from '@/lib/format/formatBytes';
import { dateTimeFormat, localeOf } from '@/lib/format/locale';

import { diffSourceOf } from '../diffSource';
import VersionDiffDialog from '../versionDiffDialog/VersionDiffDialog';
import styles from './FileVersionList.module.css';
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
	// Only for the kinds with lines to compare: text, Word and PDF.
	readonly onCompare: ((version: FileVersionDto) => void) | null;
};

export default function FileVersionList({ file }: FileVersionListProps): ReactElement {
	const { t, i18n } = useTranslation();
	const headingId = useId();
	const locale = localeOf(i18n);
	const dateFormat = dateTimeFormat(locale, { dateStyle: 'short', timeStyle: 'short' });
	const formatDate = (iso: string): string => dateFormat.format(new Date(iso));
	const { versions, download, restore, remove } = useFileVersions(file, formatDate);
	const [deleting, setDeleting] = useState<FileVersionDto | null>(null);
	const [comparing, setComparing] = useState<FileVersionDto | null>(null);
	const diffSource = diffSourceOf(previewKindOf(file.name));

	async function confirmDelete(): Promise<void> {
		if (deleting === null) {
			return;
		}

		await remove(deleting);
		setDeleting(null);
	}

	return (
		<section className={detailsStyles.detailsSharing} aria-labelledby={headingId}>
			<h3 id={headingId} className={detailsStyles.detailsSubtitle}>
				{t('details.versions.title')}
			</h3>
			<QueryList state={versions} empty={<p className={detailsStyles.detailsHint}>{t('details.versions.none')}</p>}>
				{(items) => (
					<ol className={styles.versionList}>
						{items.map((version) => (
							<VersionRow
								key={version.id}
								version={version}
								date={formatDate(version.createdAt)}
								size={formatBytes(version.sizeBytes, locale)}
								onDownload={download}
								onRestore={restore}
								onDelete={setDeleting}
								onCompare={diffSource === null ? null : setComparing}
							/>
						))}
					</ol>
				)}
			</QueryList>
			{comparing !== null && diffSource !== null && (
				<VersionDiffDialog
					file={file}
					version={comparing}
					versionDate={formatDate(comparing.createdAt)}
					source={diffSource}
					onClose={() => setComparing(null)}
				/>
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

function VersionRow({
	version,
	date,
	size,
	onDownload,
	onRestore,
	onDelete,
	onCompare,
}: VersionRowProps): ReactElement {
	const { t } = useTranslation();

	return (
		<li className={styles.versionRow}>
			<span className={styles.versionText}>
				<time dateTime={version.createdAt}>{date}</time>
				<span className={styles.versionSize}>{size}</span>
			</span>
			<span className={styles.versionActions}>
				{onCompare !== null && (
					<IconButton
						label={t('details.versions.compare', { date })}
						icon={GitCompare}
						onClick={() => onCompare(version)}
					/>
				)}
				<IconButton
					label={t('details.versions.download', { date })}
					icon={Download}
					onClick={() => onDownload(version)}
				/>
				<IconButton
					label={t('details.versions.restore', { date })}
					icon={RotateCcw}
					onClick={() => onRestore(version)}
				/>
				<IconButton label={t('details.versions.delete', { date })} icon={Trash2} onClick={() => onDelete(version)} />
			</span>
		</li>
	);
}
