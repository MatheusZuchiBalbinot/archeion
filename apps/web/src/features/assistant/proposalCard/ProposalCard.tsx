import {
	CircleCheck,
	FolderInput,
	FolderPlus,
	History,
	LibraryBig,
	PencilLine,
	Trash2,
	Wand2,
	type LucideIcon,
} from 'lucide-react';
import { useId, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import {
	PROPOSAL_KIND,
	type AssistantFolderRef,
	type AssistantNodeRef,
	type AssistantProposal,
} from '@archeion/shared';

import { describeApiError } from '@/api/describeApiError';
import { ICON_SIZE, STATUS } from '@/constants/archeion';
import { describeFieldError } from '@/features/itemDialogs/folderErrors';
import { withLinksEnded } from '@/features/items/data/endedLinks';
import NodeIcon from '@/features/items/NodeIcon';
import { assertUnreachable } from '@/lib/assertUnreachable';
import { cx } from '@/lib/cx';
import { dateTimeFormat, localeOf } from '@/lib/locale';

import { useAssistant } from '../assistantContext';
import type { ProposalEntry, ProposalState } from '../assistantConversation/assistantConversation';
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
		const outcomeState: ProposalState = outcome.ok
			? { status: 'done', revokedLinkCount: outcome.data.revokedLinkCount }
			: { status: 'failed', error: outcome.error };

		setProposalState(entryId, entry.id, outcomeState);
	}

	function dismiss(): void {
		setProposalState(entryId, entry.id, { status: 'dismissed' });
	}

	return (
		<article className={styles.proposalCard} aria-labelledby={titleId} data-status={state.status}>
			<header className={styles.proposalHead}>
				<span className={styles.proposalIcon} data-kind={proposal.kind} aria-hidden="true">
					<Icon size={ICON_SIZE.md} />
				</span>
				<h3 id={titleId} className={styles.proposalTitle}>
					{useProposalTitle(proposal)}
				</h3>
			</header>
			<p className={styles.proposalReason}>{proposal.reason}</p>
			{'nodes' in proposal && <ProposalItems nodes={proposal.nodes} />}
			<div className={styles.proposalFoot} role="status">
				{state.status === STATUS.pending && (
					<>
						<button type="button" className="button" onClick={() => void confirm()}>
							{t('assistant.proposals.confirm')}
						</button>
						<button type="button" className="button button-secondary" onClick={dismiss}>
							{t('assistant.proposals.dismiss')}
						</button>
					</>
				)}
				{state.status === STATUS.running && <p className={styles.proposalState}>{t('assistant.proposals.running')}</p>}
				{state.status === STATUS.done && (
					<p className={cx(styles.proposalState, styles.proposalDone)}>
						<CircleCheck size={ICON_SIZE.md} aria-hidden="true" />
						{withLinksEnded(t('assistant.proposals.done'), state.revokedLinkCount, t)}
					</p>
				)}
				{state.status === STATUS.failed && (
					<>
						<p className={cx(styles.proposalState, styles.proposalFailed)}>
							{describeFieldError(state.error, t) ?? describeApiError(state.error, t)}
						</p>
						<button type="button" className="button button-secondary" onClick={() => void confirm()}>
							{t('assistant.retry')}
						</button>
					</>
				)}
				{state.status === STATUS.dismissed && (
					<p className={styles.proposalState}>{t('assistant.proposals.dismissed')}</p>
				)}
				{state.status === STATUS.earlier && <p className={styles.proposalState}>{t('assistant.proposals.earlier')}</p>}
			</div>
		</article>
	);
}

function ProposalItems({ nodes }: ProposalItemsProps): ReactElement {
	return (
		<ul className={styles.proposalItems}>
			{nodes.map((node) => (
				<li key={node.id}>
					<NodeIcon kind={node.kind} name={node.name} size={ICON_SIZE.sm} />
					<span>{node.name}</span>
				</li>
			))}
		</ul>
	);
}

// What the card does, in a line: the names as they were when the assistant proposed it.
function useProposalTitle(proposal: AssistantProposal): string {
	const { t, i18n } = useTranslation();
	const momentFormat = dateTimeFormat(localeOf(i18n), { dateStyle: 'medium', timeStyle: 'short' });

	function folderName(folder: AssistantFolderRef): string {
		return folder.isRoot ? t('folders.rootName') : `“${folder.name}”`;
	}

	switch (proposal.kind) {
		case PROPOSAL_KIND.createFolder:
			return t('assistant.proposals.createFolder', { name: proposal.name, parent: folderName(proposal.parent) });
		case PROPOSAL_KIND.rename:
			return t('assistant.proposals.rename', { name: proposal.node.name, newName: proposal.newName });
		case PROPOSAL_KIND.move:
			return t('assistant.proposals.move', {
				count: proposal.nodes.length,
				destination: folderName(proposal.destination),
			});
		case PROPOSAL_KIND.trash:
			return t('assistant.proposals.trash', { count: proposal.nodes.length });
		case PROPOSAL_KIND.addToCollection:
			return t('assistant.proposals.addToCollection', { count: proposal.nodes.length, name: proposal.collection.name });
		case PROPOSAL_KIND.rewind:
			return t('assistant.proposals.rewind', {
				folder: folderName(proposal.folder),
				when: momentFormat.format(new Date(proposal.at)),
				count: proposal.itemIds.length,
			});
		case PROPOSAL_KIND.createRule:
			return t('assistant.proposals.createRule', {
				words: proposal.nameContains,
				destination: folderName(proposal.destination),
			});
		default:
			return assertUnreachable(proposal);
	}
}
