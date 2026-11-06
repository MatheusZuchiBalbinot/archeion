import { useQueryClient } from '@tanstack/react-query';

import { PROPOSAL_KIND, type AssistantProposal } from '@archeion/shared';

import { createRule } from '@/api/account/rulesApi';
import type { ApiResult } from '@/api/client';
import { addToCollection } from '@/api/drive/collectionsApi';
import { applyRewind, createFolder, moveNodes, updateNode } from '@/api/drive/foldersApi';
import { moveManyToTrash } from '@/api/drive/trashApi';
import { QUERY_KEYS } from '@/api/queryKeys';
import { EMPTY_SUCCESS } from '@/constants/archeion';
import { assertUnreachable } from '@/lib/assertUnreachable';

type Outcome = ApiResult<null>;

/**
 * Carries out a proposal the person confirmed, through the same endpoints (and checks) as the
 * rest of the app. A move or a trash of several items is one request, all or none, as the bulk bar
 * does; adding to a collection goes item by item and stops at the first failure.
 */
export function useProposalRunner(): (proposal: AssistantProposal) => Promise<Outcome> {
	const queryClient = useQueryClient();

	async function run(proposal: AssistantProposal): Promise<Outcome> {
		const outcome = await carryOut(proposal);

		await Promise.all([
			queryClient.invalidateQueries({ queryKey: QUERY_KEYS.folders }),
			queryClient.invalidateQueries({ queryKey: QUERY_KEYS.trash }),
		]);

		return outcome;
	}

	return run;
}

async function carryOut(proposal: AssistantProposal): Promise<Outcome> {
	switch (proposal.kind) {
		case PROPOSAL_KIND.createFolder:
			return toOutcome(await createFolder({ parentId: proposal.parent.id, name: proposal.name }));
		case PROPOSAL_KIND.rename:
			return toOutcome(await updateNode(proposal.node.id, { name: proposal.newName }));
		case PROPOSAL_KIND.move:
			return toOutcome(await moveNodes({ nodeIds: proposal.nodes.map((node) => node.id), parentId: proposal.destination.id }));
		case PROPOSAL_KIND.trash:
			return toOutcome(await moveManyToTrash(proposal.nodes.map((node) => node.id)));
		case PROPOSAL_KIND.addToCollection:
			return eachInTurn(proposal.nodes.map((node) => () => addToCollection(proposal.collection.id, node.id)));
		case PROPOSAL_KIND.rewind:
			return toOutcome(await applyRewind({ folderId: proposal.folder.id, at: proposal.at, itemIds: proposal.itemIds }));
		case PROPOSAL_KIND.createRule:
			return toOutcome(
				await createRule({ nameContains: proposal.nameContains, fileType: proposal.fileType, destinationId: proposal.destination.id }),
			);
		default:
			return assertUnreachable(proposal);
	}
}

async function eachInTurn(steps: ReadonlyArray<() => Promise<ApiResult<unknown>>>): Promise<Outcome> {
	for (const step of steps) {
		const result = await step();

		if (!result.ok) {
			return toOutcome(result);
		}
	}

	return EMPTY_SUCCESS;
}

function toOutcome(result: ApiResult<unknown>): Outcome {
	return result.ok ? EMPTY_SUCCESS : { ok: false, error: result.error };
}
