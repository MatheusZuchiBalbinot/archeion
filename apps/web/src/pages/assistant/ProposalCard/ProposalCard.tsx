import { CircleCheck, FolderInput, FolderPlus, History, LibraryBig, PencilLine, Trash2, Wand2, type LucideIcon } from 'lucide-react';
import { useId, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import type { AssistantFolderRef, AssistantNodeRef, AssistantProposal } from '@archeion/shared';

import { describeApiError } from '@/api/describeApiError';
import { useAssistant } from '@/components/assistant/assistantContext/assistantContext';
import { describeFieldError } from '@/components/nodeDialogs/folderErrors/folderErrors';
import NodeIcon from '@/components/nodes/NodeIcon/NodeIcon';
import type { ProposalEntry } from '@/domain/assistant/assistantConversation';
import { assertUnreachable } from '@/lib/assertUnreachable';
import { cx } from '@/lib/cx';

import styles from './ProposalCard.module.css';
import { useProposalRunner } from './useProposalRunner';

type ProposalCardProps = {
	readonly entryId: number;
	readonly entry: ProposalEntry;
};

type ProposalItemsProps = {
	readonly nodes: ReadonlyArray<AssistantNodeRef>;
};

const KIND_ICONS: Readonly<Record<AssistantProposal['kind'], LucideIcon>> = {
	createFolder: FolderPlus,
	rename: PencilLine,
	move: FolderInput,
	trash: Trash2,
	createRule: Wand2,
	addToCollection: LibraryBig,
	rewind: History,
};
const ICON_SIZE = 16;
const ITEM_ICON_SIZE = 14;

/**
 * Confirming calls the usual endpoint.
 */
export default function ProposalCard({ entryId, entry }: ProposalCardProps): ReactElement {
	const { t } = useTranslation();
	const titleId = useId();
	const { setProposalState } = useAssistant();
	const runProposal = useProposalRunner();
	const { proposal, state } = entry;
	const Icon = KIND_ICONS[proposal.kind];

	async function confirm(): Promise<void> {
		setProposalState(entryId, entry.id, { status: 'running' });

		const outcome = await runProposal(proposal);

		setProposalState(entryId, entry.id, outcome.ok ? { status: 'done' } : { status: 'failed', error: outcome.error });
	}

	function dismiss(): void {
		setProposalState(entryId, entry.id, { status: 'dismissed' });
	}

	return (
		<article className={styles.proposalCard} aria-labelledby={titleId} data-status={state.status}>
			<header className={styles.proposalHead}>
				<span className={styles.proposalIcon} data-kind={proposal.kind} aria-hidden="true">
					<Icon size={ICON_SIZE} />
				</span>
				<h3 id={titleId} className={styles.proposalTitle}>
					{useProposalTitle(proposal)}
				</h3>
			</header>
			<p className={styles.proposalReason}>{proposal.reason}</p>
			{'nodes' in proposal && <ProposalItems nodes={proposal.nodes} />}
			<div className={styles.proposalFoot} role="status">
				{state.status === 'pending' && (
					<>
						<button type="button" className="button" onClick={() => void confirm()}>
							{t('assistant.proposals.confirm')}
						</button>
						<button type="button" className="button button-secondary" onClick={dismiss}>
							{t('assistant.proposals.dismiss')}
						</button>
					</>
				)}
				{state.status === 'running' && <p className={styles.proposalState}>{t('assistant.proposals.running')}</p>}
				{state.status === 'done' && (
					<p className={cx(styles.proposalState, styles.proposalDone)}>
						<CircleCheck size={ICON_SIZE} aria-hidden="true" />
						{t('assistant.proposals.done')}
					</p>
				)}
				{state.status === 'failed' && (
					<>
						<p className={cx(styles.proposalState, styles.proposalFailed)}>
							{describeFieldError(state.error, t) ?? describeApiError(state.error, t)}
						</p>
						<button type="button" className="button button-secondary" onClick={() => void confirm()}>
							{t('assistant.retry')}
						</button>
					</>
				)}
				{state.status === 'dismissed' && <p className={styles.proposalState}>{t('assistant.proposals.dismissed')}</p>}
			</div>
		</article>
	);
}

function ProposalItems({ nodes }: ProposalItemsProps): ReactElement {
	return (
		<ul className={styles.proposalItems}>
			{nodes.map((node) => (
				<li key={node.id}>
					<NodeIcon kind={node.kind} name={node.name} size={ITEM_ICON_SIZE} />
					<span>{node.name}</span>
				</li>
			))}
		</ul>
	);
}

// What the card does, in a line: the names as they were when the assistant proposed it.
function useProposalTitle(proposal: AssistantProposal): string {
	const { t, i18n } = useTranslation();
	const momentFormat = new Intl.DateTimeFormat(i18n.resolvedLanguage ?? i18n.language, { dateStyle: 'medium', timeStyle: 'short' });

	function folderName(folder: AssistantFolderRef): string {
		return folder.isRoot ? t('folders.rootName') : `“${folder.name}”`;
	}

	switch (proposal.kind) {
		case 'createFolder':
			return t('assistant.proposals.createFolder', { name: proposal.name, parent: folderName(proposal.parent) });
		case 'rename':
			return t('assistant.proposals.rename', { name: proposal.node.name, newName: proposal.newName });
		case 'move':
			return t('assistant.proposals.move', { count: proposal.nodes.length, destination: folderName(proposal.destination) });
		case 'trash':
			return t('assistant.proposals.trash', { count: proposal.nodes.length });
		case 'addToCollection':
			return t('assistant.proposals.addToCollection', { count: proposal.nodes.length, name: proposal.collection.name });
		case 'rewind':
			return t('assistant.proposals.rewind', {
				folder: folderName(proposal.folder),
				when: momentFormat.format(new Date(proposal.at)),
				count: proposal.changes,
			});
		case 'createRule':
			return t('assistant.proposals.createRule', { words: proposal.nameContains, destination: folderName(proposal.destination) });
		default:
			return assertUnreachable(proposal);
	}
}
