import type { TFunction } from 'i18next';
import { Download, FolderInput, Link2, MoreHorizontal, PencilLine, Trash2 } from 'lucide-react';
import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';

import type { FileDto, NodeDto } from '@archeion/shared';

import { folderRoute } from '@/app/routes';
import NodeIcon from '@/components/files/NodeIcon';
import Menu, { type MenuItem } from '@/components/ui/Menu';
import { formatBytes } from '@/lib/formatBytes';

export type NodeActions = {
	readonly onRename: (node: NodeDto) => void;
	readonly onMove: (node: NodeDto) => void;
	readonly onDownload: (file: FileDto) => void;
	readonly onTrash: (node: NodeDto) => void;
	readonly onShare: (file: FileDto) => void;
};

type NodeListProps = {
	readonly caption: string;
	readonly nodes: ReadonlyArray<NodeDto>;
	readonly actions: NodeActions;
};

type NodeRowProps = {
	readonly node: NodeDto;
	readonly actions: NodeActions;
	readonly locale: string;
	readonly dateFormat: Intl.DateTimeFormat;
};

const ICON_SIZE = 16;

export default function NodeList({ caption, nodes, actions }: NodeListProps): ReactElement {
	const { t, i18n } = useTranslation();
	const locale = i18n.resolvedLanguage ?? i18n.language;
	const dateFormat = new Intl.DateTimeFormat(locale, { dateStyle: 'medium' });

	return (
		<table className="node-table">
			<caption className="visually-hidden">{caption}</caption>
			<thead>
				<tr>
					<th scope="col">{t('folders.columns.name')}</th>
					<th scope="col" className="column-numeric">
						{t('folders.columns.size')}
					</th>
					<th scope="col" className="column-numeric">
						{t('folders.columns.modified')}
					</th>
					<th scope="col" className="column-actions">
						<span className="visually-hidden">{t('folders.columns.actions')}</span>
					</th>
				</tr>
			</thead>
			<tbody>
				{nodes.map((node) => (
					<NodeRow key={node.id} node={node} actions={actions} locale={locale} dateFormat={dateFormat} />
				))}
			</tbody>
		</table>
	);
}

function NodeRow({ node, actions, locale, dateFormat }: NodeRowProps): ReactElement {
	const { t } = useTranslation();
	const modified = dateFormat.format(new Date(node.updatedAt));
	const size = node.kind === 'file' ? formatBytes(node.sizeBytes, locale) : null;
	// On narrow screens the size and date columns give way to this line under the name.
	const meta = size === null ? modified : `${size} · ${modified}`;

	return (
		<tr>
			<th scope="row">
				<div className="node-name">
					<NodeIcon kind={node.kind} name={node.name} />
					<span className="node-name-text">
						{node.kind === 'folder' ? (
							<Link to={folderRoute(node.id)} className="node-link">
								{node.name}
							</Link>
						) : (
							<span className="node-label">{node.name}</span>
						)}
						<span className="node-meta">{meta}</span>
					</span>
				</div>
			</th>
			<td className="column-numeric">{size}</td>
			<td className="column-numeric">{modified}</td>
			<td className="column-actions">
				<Menu
					label={t('folders.actionsLabel', { name: node.name })}
					tooltip={t('folders.actionsLabel', { name: node.name })}
					triggerClassName="button button-quiet button-icon"
					trigger={<MoreHorizontal size={ICON_SIZE} aria-hidden="true" />}
					placement="below-end"
					items={menuItemsOf(node, actions, t)}
				/>
			</td>
		</tr>
	);
}

function menuItemsOf(node: NodeDto, actions: NodeActions, t: TFunction): ReadonlyArray<MenuItem> {
	const shared: ReadonlyArray<MenuItem> = [
		{ key: 'rename', label: t('folders.rename'), icon: PencilLine, onSelect: () => actions.onRename(node) },
		{ key: 'move', label: t('folders.move'), icon: FolderInput, onSelect: () => actions.onMove(node) },
		{ key: 'trash', label: t('folders.trash'), icon: Trash2, tone: 'danger', onSelect: () => actions.onTrash(node) },
	];

	if (node.kind === 'folder') {
		return shared;
	}

	return [
		{ key: 'download', label: t('folders.download'), icon: Download, onSelect: () => actions.onDownload(node) },
		{ key: 'share', label: t('shares.share'), icon: Link2, onSelect: () => actions.onShare(node) },
		...shared,
	];
}
