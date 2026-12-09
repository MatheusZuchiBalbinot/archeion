import { RotateCcw, Trash2 } from 'lucide-react';
import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import { NODE_KIND, type TrashEntry } from '@archeion/shared';

import { getTrashedFileLink } from '@/api/drive/trashApi';
import Dialog from '@/components/ui/overlays/dialog/Dialog';
import { ICON_SIZE } from '@/constants/archeion';
import PreviewContent from '@/features/preview/previewContent/PreviewContent';
import type { PreviewSource } from '@/features/preview/previewSource';
import { navigateTo } from '@/lib/navigation';

type TrashPreviewDialogProps = {
	readonly entry: TrashEntry;
	readonly onRestore: (entry: TrashEntry) => void;
	readonly onDelete: (entry: TrashEntry) => void;
	readonly onClose: () => void;
};

/**
 * A file in the trash, looked at before deciding: read only (no editing, no sharing, no links, which
 * the trash revoked), with the two ways out of the trash at hand.
 */
export default function TrashPreviewDialog({
	entry,
	onRestore,
	onDelete,
	onClose,
}: TrashPreviewDialogProps): ReactElement {
	const { t } = useTranslation();
	const source = trashedSourceOf(entry);

	async function download(): Promise<void> {
		const url = await source.signedUrl();

		if (url.ok) {
			navigateTo(url.data);
		}
	}

	return (
		<Dialog title={entry.node.name} size="wide" onClose={onClose}>
			<div className="dialog-actions">
				<button type="button" className="button" onClick={() => onRestore(entry)}>
					<RotateCcw size={ICON_SIZE.md} aria-hidden="true" />
					{t('trash.restore')}
				</button>
				<button type="button" className="button button-danger" onClick={() => onDelete(entry)}>
					<Trash2 size={ICON_SIZE.md} aria-hidden="true" />
					{t('trash.deleteForever.open')}
				</button>
				<button type="button" className="button button-secondary" onClick={onClose}>
					{t('viewer.close')}
				</button>
			</div>
			<PreviewContent source={source} onDownload={() => void download()} />
		</Dialog>
	);
}

function trashedSourceOf(entry: TrashEntry): PreviewSource {
	const { node } = entry;
	const sizeBytes = node.kind === NODE_KIND.file ? node.sizeBytes : 0;

	return {
		cacheKey: `trash:${entry.batchId}:${node.id}`,
		name: node.name,
		sizeBytes,
		signedUrl: async () => {
			const link = await getTrashedFileLink(node.id);

			return link.ok ? { ok: true, data: link.data.url } : link;
		},
	};
}
