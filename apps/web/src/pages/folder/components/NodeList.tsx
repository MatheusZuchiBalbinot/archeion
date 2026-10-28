import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';

import type { FileDto, NodeDto } from '@archeion/shared';

import { folderRoute } from '@/app/routes';
import { formatBytes } from '@/lib/formatBytes';

type NodeListProps = {
	readonly nodes: ReadonlyArray<NodeDto>;
	readonly onRename: (node: NodeDto) => void;
	readonly onMove: (node: NodeDto) => void;
	readonly onDownload: (file: FileDto) => void;
	readonly onTrash: (node: NodeDto) => void;
	readonly onShare: (file: FileDto) => void;
};

export default function NodeList({ nodes, onRename, onMove, onDownload, onTrash, onShare }: NodeListProps): ReactElement {
	const { t, i18n } = useTranslation();
	const locale = i18n.resolvedLanguage ?? i18n.language;

	return (
		<ul className="folder-list">
			{nodes.map((node) => (
				<li key={node.id} className="folder-row">
					{node.kind === 'folder' ? (
						<Link to={folderRoute(node.id)} className="folder-link">
							{node.name}
						</Link>
					) : (
						<span className="file-entry">
							<span className="file-name">{node.name}</span>
							<span className="muted">{formatBytes(node.sizeBytes, locale)}</span>
						</span>
					)}
					<div className="row-actions">
						{/* The accessible name keeps the visible word first and adds which item it acts on. */}
						{node.kind === 'file' && (
							<button
								type="button"
								className="button button-quiet"
								aria-label={t('folders.downloadLabel', { name: node.name })}
								onClick={() => onDownload(node)}
							>
								{t('folders.download')}
							</button>
						)}
						{node.kind === 'file' && (
							<button
								type="button"
								className="button button-quiet"
								aria-label={t('shares.shareLabel', { name: node.name })}
								onClick={() => onShare(node)}
							>
								{t('shares.share')}
							</button>
						)}
						<button
							type="button"
							className="button button-quiet"
							aria-label={t('folders.renameLabel', { name: node.name })}
							onClick={() => onRename(node)}
						>
							{t('folders.rename')}
						</button>
						<button
							type="button"
							className="button button-quiet"
							aria-label={t('folders.moveLabel', { name: node.name })}
							onClick={() => onMove(node)}
						>
							{t('folders.move')}
						</button>
						<button
							type="button"
							className="button button-quiet"
							aria-label={t('folders.trashLabel', { name: node.name })}
							onClick={() => onTrash(node)}
						>
							{t('folders.trash')}
						</button>
					</div>
				</li>
			))}
		</ul>
	);
}
