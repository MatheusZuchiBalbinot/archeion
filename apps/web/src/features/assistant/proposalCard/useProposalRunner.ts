import { useQueryClient } from '@tanstack/react-query';

import type { AssistantProposal } from '@archeion/shared';

import type { ApiResult } from '@/api/client';
import { QUERY_KEYS } from '@/api/queryKeys';
import { addToCollection } from '@/features/items/data/collectionsApi';
import { applyRewind, createFolder, updateNode } from '@/features/items/data/foldersApi';
import { moveToTrash } from '@/features/items/data/trashApi';
import { createRule } from '@/features/rules/rulesApi';
import { assertUnreachable } from '@/lib/assertUnreachable';

type Outcome = ApiResult<null>;

const DONE: Outcome = { ok: true, data: null };

/**
 * Carries out a proposal the person confirmed, through the same endpoints (and checks) as the
 * rest of the app. Items go one at a time and stop at the first failure, as the bulk bar does.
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
		case 'createFolder':
			return toOutcome(await createFolder({ parentId: proposal.parent.id, name: proposal.name }));
		case 'rename':
			return toOutcome(await updateNode(proposal.node.id, { name: proposal.newName }));
		case 'move':
			return eachInTurn(proposal.nodes.map((node) => () => updateNode(node.id, { parentId: proposal.destination.id })));
		case 'trash':
			return eachInTurn(proposal.nodes.map((node) => () => moveToTrash(node.id)));
		case 'addToCollection':
			return eachInTurn(proposal.nodes.map((node) => () => addToCollection(proposal.collection.id, node.id)));
		case 'rewind':
			return toOutcome(await applyRewind(proposal.folder.id, proposal.at));
		case 'createRule':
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

	return DONE;
}

function toOutcome(result: ApiResult<unknown>): Outcome {
	return result.ok ? DONE : { ok: false, error: result.error };
}
