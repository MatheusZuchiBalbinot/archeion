import { describe, expect, it } from 'vitest';

import { nodeIdSchema, type AssistantProposal } from '@archeion/shared';

import { createProposalCollector } from './proposalCollector';

const PARENT = { id: nodeIdSchema.parse('01900000-0000-7000-8000-000000000001'), name: 'Casa', isRoot: false };
const CONTRACTS: AssistantProposal = {
	kind: 'createFolder',
	reason: 'Para os contratos',
	parent: PARENT,
	name: 'Contratos',
};

describe('createProposalCollector', () => {
	it('keeps each proposal once, in the order they came', () => {
		const collector = createProposalCollector();
		const receipts: AssistantProposal = { ...CONTRACTS, name: 'Recibos' };

		collector.add(CONTRACTS);
		collector.add(receipts);
		collector.add({ ...CONTRACTS });

		expect(collector.list()).toEqual([CONTRACTS, receipts]);
	});
});
