import type { AssistantProposal } from '@archeion/shared';

export type ProposalCollector = {
	readonly add: (proposal: AssistantProposal) => void;
	readonly list: () => ReadonlyArray<AssistantProposal>;
};

/**
 * The proposals of one turn. A proposal made twice (models do call a tool again) is kept once.
 */
export function createProposalCollector(): ProposalCollector {
	const proposals: AssistantProposal[] = [];

	function add(proposal: AssistantProposal): void {
		const serialized = JSON.stringify(proposal);
		const isRepeated = proposals.some((existing) => JSON.stringify(existing) === serialized);

		if (isRepeated) {
			return;
		}

		proposals.push(proposal);
	}

	return { add, list: () => [...proposals] };
}
