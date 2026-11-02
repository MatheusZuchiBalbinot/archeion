import { useQuery } from '@tanstack/react-query';
import type { TFunction } from 'i18next';
import { Download, FolderInput, LibraryBig, PencilLine, Star, StarOff, X } from 'lucide-react';
import { useEffect, useId, useRef, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import { fileCategoryOf, fileExtensionOf, type NodeDto, type NodeLocation } from '@archeion/shared';

import { QUERY_KEYS } from '@/api/queryKeys';
import { queryStateOf } from '@/api/queryState';
import { listShareLinks } from '@/api/sharesApi';
import LocationLink from '@/components/nodes/LocationLink/LocationLink';
import type { NodeActions } from '@/components/nodes/nodeActions/nodeActions';
import NodeIcon from '@/components/nodes/NodeIcon/NodeIcon';
import Thumbnail from '@/components/nodes/Thumbnail/Thumbnail';
import IconButton from '@/components/ui/IconButton/IconButton';
import InlineStatus from '@/components/ui/InlineStatus/InlineStatus';
import { assertUnreachable } from '@/lib/assertUnreachable';
import { formatBytes } from '@/lib/formatBytes';

import DocumentFields from '../DocumentFields/DocumentFields';
import FileVersionList from '../FileVersionList/FileVersionList';
import NodeActivityList from '../NodeActivityList/NodeActivityList';
import NodeFacts from '../NodeFacts/NodeFacts';
import NodeNotes from '../NodeNotes/NodeNotes';
import NodeSummary from '../NodeSummary/NodeSummary';
import SelectionDetails from '../SelectionDetails/SelectionDetails';

// What the panel describes: an item and the folder it is in (null for the root), or several selected
// items at once.
export type DetailsSubject =
	| { readonly kind: 'item'; readonly node: NodeDto; readonly location: NodeLocation | null }
	| { readonly kind: 'selection'; readonly nodes: ReadonlyArray<NodeDto> };

type DetailsPanelProps = {
	readonly subject: DetailsSubject | null;
	readonly actions: NodeActions;
	readonly onClose: () => void;
};

type SubjectDetailsProps = {
	readonly subject: Extract<DetailsSubject, { kind: 'item' }>;
	readonly actions: NodeActions;
};

type PanelContentProps = {
	readonly subject: DetailsSubject | null;
	readonly actions: NodeActions;
};

type FileSharingProps = {
	readonly fileId: string;
	readonly onManage: () => void;
};

const ICON_SIZE = 16;
const PREVIEW_ICON_SIZE = 40;

/**
 * Beside the list, what there is to know about one item (what it is, how big, where, when, and
 * whether it is shared, with the actions that change it) or, while several are selected, what they
 * add up to. Focus moves to its heading as it opens.
 */
export default function DetailsPanel({ subject, actions, onClose }: DetailsPanelProps): ReactElement {
	const { t } = useTranslation();
	const headingId = useId();
	const headingRef = useRef<HTMLHeadingElement>(null);

	// Focus goes to the panel as it opens, and back to what had it (the button or the menu) as it closes.
	useEffect(() => {
		const previouslyFocused = document.activeElement;

		headingRef.current?.focus();

		return () => {
			if (previouslyFocused instanceof HTMLElement && previouslyFocused.isConnected) {
				previouslyFocused.focus();
			}
		};
	}, []);

	return (
		<section className="details-panel" aria-labelledby={headingId}>
			<div className="details-header">
				<h2 id={headingId} ref={headingRef} tabIndex={-1} className="details-title">
					{t('details.title')}
				</h2>
				<IconButton label={t('details.close')} icon={X} onClick={onClose} />
			</div>
			<PanelContent subject={subject} actions={actions} />
		</section>
	);
}

function PanelContent({ subject, actions }: PanelContentProps): ReactElement {
	const { t } = useTranslation();

	if (subject === null) {
		return <p className="details-hint">{t('details.emptyHint')}</p>;
	}

	switch (subject.kind) {
		case 'item':
			return <SubjectDetails subject={subject} actions={actions} />;
		case 'selection':
			return <SelectionDetails nodes={subject.nodes} />;
		default:
			return assertUnreachable(subject);
	}
}

function SubjectDetails({ subject, actions }: SubjectDetailsProps): ReactElement {
	const { t, i18n } = useTranslation();
	const locale = i18n.resolvedLanguage ?? i18n.language;
	const dateFormat = new Intl.DateTimeFormat(locale, { dateStyle: 'long', timeStyle: 'short' });
	const { node, location } = subject;
	// The root comes from the API with an empty name: it shows under the label the rest of the app gives it.
	const name = node.parentId === null ? t('folders.rootName') : node.name;

	return (
		<>
			<div className="details-preview" data-category={node.kind === 'folder' ? 'folder' : fileCategoryOf(node.name)}>
				{node.kind === 'file' ? (
					<Thumbnail file={node} iconSize={PREVIEW_ICON_SIZE} />
				) : (
					<NodeIcon kind="folder" name={node.name} size={PREVIEW_ICON_SIZE} color={node.color} />
				)}
			</div>
			<h3 className="details-name">{name}</h3>
			<p className="details-kind">{describeKind(node, t)}</p>
			<div className="details-actions">
				{node.kind === 'file' && (
					<button type="button" className="button button-secondary" onClick={() => actions.onDownload(node)}>
						<Download size={ICON_SIZE} aria-hidden="true" />
						{t('folders.download')}
					</button>
				)}
				<IconButton
					label={t(node.isStarred ? 'favorites.remove' : 'favorites.add')}
					icon={node.isStarred ? StarOff : Star}
					onClick={() => actions.onToggleStar(node)}
				/>
				<IconButton label={t('folders.rename')} icon={PencilLine} onClick={() => actions.onRename(node)} />
				<IconButton label={t('folders.move')} icon={FolderInput} onClick={() => actions.onMove(node)} />
				<IconButton label={t('collections.addTo')} icon={LibraryBig} onClick={() => actions.onCollect([node])} />
			</div>
			<dl className="details-list">
				{node.kind === 'file' && (
					<>
						<dt>{t('folders.columns.size')}</dt>
						<dd>{formatBytes(node.sizeBytes, locale)}</dd>
					</>
				)}
				<dt>{t('folders.columns.location')}</dt>
				<dd>{location === null ? t('folders.rootName') : <LocationLink location={location} />}</dd>
				<dt>{t('folders.columns.modified')}</dt>
				<dd>{dateFormat.format(new Date(node.updatedAt))}</dd>
				<dt>{t('details.created')}</dt>
				<dd>{dateFormat.format(new Date(node.createdAt))}</dd>
				<dt>{t('details.starred')}</dt>
				<dd>{t(node.isStarred ? 'details.yes' : 'details.no')}</dd>
			</dl>
			{/* Keyed by the item and its content, so a new version starts each over; each key its own. */}
			<NodeSummary key={`summary:${node.id}:${node.updatedAt}`} nodeId={node.id} />
			{node.kind === 'file' && <DocumentFields key={`fields:${node.id}:${node.updatedAt}`} fileId={node.id} />}
			<NodeFacts node={node} />
			{node.kind === 'file' && <FileSharing fileId={node.id} onManage={() => actions.onShare(node)} />}
			{node.kind === 'file' && <FileVersionList file={node} />}
			<NodeNotes key={node.id} nodeId={node.id} />
			<NodeActivityList nodeId={node.id} />
		</>
	);
}

// The file's active links, as the share dialog lists them, and the way to that dialog.
function FileSharing({ fileId, onManage }: FileSharingProps): ReactElement {
	const { t, i18n } = useTranslation();
	const headingId = useId();
	const linksQuery = useQuery({ queryKey: QUERY_KEYS.shareLinks(fileId), queryFn: () => listShareLinks(fileId) });
	const links = queryStateOf(linksQuery);
	const dateFormat = new Intl.DateTimeFormat(i18n.resolvedLanguage ?? i18n.language, { dateStyle: 'short', timeStyle: 'short' });

	return (
		<section className="details-sharing" aria-labelledby={headingId}>
			<h3 id={headingId} className="details-subtitle">
				{t('details.sharing')}
			</h3>
			{links.status !== 'ready' && <InlineStatus state={links} />}
			{links.status === 'ready' && links.data.items.length === 0 && <p className="details-hint">{t('shares.dialog.none')}</p>}
			{links.status === 'ready' && links.data.items.length > 0 && (
				<ul className="details-links">
					{links.data.items.map((link) => (
						<li key={link.id}>{t('shares.dialog.expires', { date: dateFormat.format(new Date(link.expiresAt)) })}</li>
					))}
				</ul>
			)}
			<button type="button" className="button button-secondary" onClick={onManage}>
				{t('details.manageLinks')}
			</button>
		</section>
	);
}

function describeKind(node: NodeDto, t: TFunction): string {
	if (node.kind === 'folder') {
		return t('details.kinds.folder');
	}

	const extension = fileExtensionOf(node.name)?.toUpperCase() ?? '';
	const category = t(`details.kinds.${fileCategoryOf(node.name)}`);

	return extension === '' ? category : `${category} · ${extension}`;
}
