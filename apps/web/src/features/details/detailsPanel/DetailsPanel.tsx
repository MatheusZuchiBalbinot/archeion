import { useQuery } from '@tanstack/react-query';
import type { TFunction } from 'i18next';
import { Download, Eye, FolderInput, LibraryBig, Link2, PencilLine, Star, StarOff, X } from 'lucide-react';
import { useEffect, useId, useRef, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';

import { fileCategoryOf, fileExtensionOf, NODE_KIND, type NodeDto, type NodeId, type NodeLocation } from '@archeion/shared';

import { shareLinksQuery } from '@/api/links/sharesApi';
import { queryStateOf } from '@/api/queryState';
import QueryList from '@/components/ui/feedback/QueryList';
import IconButton from '@/components/ui/IconButton';
import { DETAILS_SUBJECT, ICON_SIZE, ROUTES } from '@/constants/archeion';
import detailsStyles from '@/features/details/details.module.css';
import { displayNameOf } from '@/features/items/folders';
import LocationLink from '@/features/items/LocationLink';
import { useItemActions } from '@/features/items/nodeActionsContext';
import NodeIcon from '@/features/items/NodeIcon';
import Thumbnail from '@/features/items/thumbnail/Thumbnail';
import { assertUnreachable } from '@/lib/assertUnreachable';
import { formatBytes } from '@/lib/formatBytes';
import { dateTimeFormat, localeOf } from '@/lib/locale';

import DocumentFields from '../DocumentFields';
import FileVersionList from '../history/fileVersionList/FileVersionList';
import NodeActivityList from '../history/nodeActivityList/NodeActivityList';
import NodeFacts from '../nodeFacts/NodeFacts';
import NodeNotes from '../nodeNotes/NodeNotes';
import NodeSummary from '../nodeSummary/NodeSummary';
import SelectionDetails from '../selectionDetails/SelectionDetails';
import styles from './DetailsPanel.module.css';

// What the panel describes: an item and the folder it is in (null for the root), or several selected
// items at once.
export type DetailsSubject =
	| { readonly kind: 'item'; readonly node: NodeDto; readonly location: NodeLocation | null }
	| { readonly kind: 'selection'; readonly nodes: ReadonlyArray<NodeDto> };

type DetailsPanelProps = {
	readonly subject: DetailsSubject | null;
	readonly onClose: () => void;
};

type SubjectDetailsProps = {
	readonly subject: Extract<DetailsSubject, { kind: 'item' }>;
};

type PanelContentProps = {
	readonly subject: DetailsSubject | null;
};

type FileSharingProps = {
	readonly fileId: NodeId;
	readonly onManage: () => void;
};

/**
 * Focus moves to its heading as it opens.
 */
export default function DetailsPanel({ subject, onClose }: DetailsPanelProps): ReactElement {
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
		<section className={styles.detailsPanel} aria-labelledby={headingId}>
			<div className={styles.detailsHeader}>
				<h2 id={headingId} ref={headingRef} tabIndex={-1} className={styles.detailsTitle}>
					{t('details.title')}
				</h2>
				<IconButton label={t('details.close')} icon={X} onClick={onClose} />
			</div>
			<PanelContent subject={subject} />
		</section>
	);
}

function PanelContent({ subject }: PanelContentProps): ReactElement {
	const { t } = useTranslation();

	if (subject === null) {
		return <p className={detailsStyles.detailsHint}>{t('details.emptyHint')}</p>;
	}

	switch (subject.kind) {
		case DETAILS_SUBJECT.item:
			return <SubjectDetails subject={subject} />;
		case DETAILS_SUBJECT.selection:
			return <SelectionDetails nodes={subject.nodes} />;
		default:
			return assertUnreachable(subject);
	}
}

function SubjectDetails({ subject }: SubjectDetailsProps): ReactElement {
	const actions = useItemActions();
	const { t, i18n } = useTranslation();
	const locale = localeOf(i18n);
	const dateFormat = dateTimeFormat(locale, { dateStyle: 'long', timeStyle: 'short' });
	const { node, location } = subject;
	const name = displayNameOf(node, t);

	return (
		<>
			<div className={detailsStyles.detailsPreview} data-category={node.kind === NODE_KIND.folder ? 'folder' : fileCategoryOf(node.name)}>
				{node.kind === NODE_KIND.file ? (
					<Thumbnail file={node} iconSize={ICON_SIZE.jumbo} />
				) : (
					<NodeIcon kind="folder" name={node.name} size={ICON_SIZE.jumbo} color={node.color} />
				)}
			</div>
			<h3 className={detailsStyles.detailsName}>{name}</h3>
			<p className={detailsStyles.detailsKind}>{describeKind(node, t)}</p>
			<div className={styles.detailsActions}>
				{node.kind === NODE_KIND.file && (
					<>
						<button type="button" className="button" onClick={() => actions.onOpen(node)}>
							<Eye size={ICON_SIZE.md} aria-hidden="true" />
							{t('details.open')}
						</button>
						<button type="button" className="button button-secondary" onClick={() => actions.onDownload(node)}>
							<Download size={ICON_SIZE.md} aria-hidden="true" />
							{t('folders.download')}
						</button>
						<IconButton label={t('shares.share')} icon={Link2} onClick={() => actions.onShare(node)} />
					</>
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
			<dl className={detailsStyles.detailsList}>
				{node.kind === NODE_KIND.file && (
					<>
						<dt>{t('folders.columns.size')}</dt>
						<dd>{formatBytes(node.sizeBytes, locale)}</dd>
					</>
				)}
				<dt>{t('folders.columns.location')}</dt>
				<dd>{location === null ? <Link to={ROUTES.home}>{t('folders.rootName')}</Link> : <LocationLink location={location} t={t} />}</dd>
				<dt>{t('folders.columns.modified')}</dt>
				<dd>{dateFormat.format(new Date(node.updatedAt))}</dd>
				<dt>{t('details.created')}</dt>
				<dd>{dateFormat.format(new Date(node.createdAt))}</dd>
				<dt>{t('details.starred')}</dt>
				<dd>{t(node.isStarred ? 'details.yes' : 'details.no')}</dd>
			</dl>
			{/* Keyed by the item and its content, so a new version starts each over; each key its own. */}
			<NodeSummary key={`summary:${node.id}:${node.updatedAt}`} nodeId={node.id} />
			{node.kind === NODE_KIND.file && <DocumentFields key={`fields:${node.id}:${node.updatedAt}`} fileId={node.id} />}
			<NodeFacts node={node} />
			{node.kind === NODE_KIND.file && <FileSharing fileId={node.id} onManage={() => actions.onShare(node)} />}
			{node.kind === NODE_KIND.file && <FileVersionList file={node} />}
			<NodeNotes key={node.id} nodeId={node.id} />
			<NodeActivityList nodeId={node.id} />
		</>
	);
}

// The file's active links, as the share dialog lists them, and the way to that dialog.
function FileSharing({ fileId, onManage }: FileSharingProps): ReactElement {
	const { t, i18n } = useTranslation();
	const headingId = useId();
	const linksQuery = useQuery(shareLinksQuery(fileId));
	const links = queryStateOf(linksQuery);
	const dateFormat = dateTimeFormat(localeOf(i18n), { dateStyle: 'short', timeStyle: 'short' });

	return (
		<section className={detailsStyles.detailsSharing} aria-labelledby={headingId}>
			<h3 id={headingId} className={detailsStyles.detailsSubtitle}>
				{t('details.sharing')}
			</h3>
			<QueryList state={links} empty={<p className={detailsStyles.detailsHint}>{t('shares.dialog.none')}</p>}>
				{(items) => (
					<ul className={styles.detailsLinks}>
						{items.map((link) => (
							<li key={link.id}>{t('shares.dialog.expires', { date: dateFormat.format(new Date(link.expiresAt)) })}</li>
						))}
					</ul>
				)}
			</QueryList>
			<button type="button" className="button button-secondary" onClick={onManage}>
				{t('details.manageLinks')}
			</button>
		</section>
	);
}

function describeKind(node: NodeDto, t: TFunction): string {
	if (node.kind === NODE_KIND.folder) {
		return t('details.kinds.folder');
	}

	const extension = fileExtensionOf(node.name)?.toUpperCase() ?? '';
	const category = t(`details.kinds.${fileCategoryOf(node.name)}`);

	return extension === '' ? category : `${category} · ${extension}`;
}
