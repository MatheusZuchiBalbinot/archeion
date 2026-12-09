import { describe, expect, it } from 'vitest';

import { assistantProposalSchema, type AssistantEntry } from '@archeion/shared';

import { chatEntriesOf, proposalOutcomesOf, type ChatEntry } from './assistantConversation';

const FOLDER_ID = '01900000-0000-7000-8000-000000000003';
const FILE_ID = '01900000-0000-7000-8000-000000000020';
const MOVE = assistantProposalSchema.parse({
	kind: 'move',
	reason: 'Junto dos outros',
	nodes: [{ id: FILE_ID, name: 'contrato.pdf', kind: 'file' }],
	destination: { id: FOLDER_ID, name: 'Contratos', isRoot: false },
});

function question(id: number, content: string): ChatEntry {
	return { id, role: 'user', content };
}

function answerWith(
	id: number,
	state: Extract<ChatEntry, { role: 'assistant' }>['proposals'][number]['state'],
): ChatEntry {
	return {
		id,
		role: 'assistant',
		content: 'Preparei a mudança.',
		toolCalls: ['propose_move'],
		proposals: [{ id: id * 10, proposal: MOVE, state }],
	};
}

describe('proposalOutcomesOf', () => {
	it('notes each card of the last answer and what became of it', () => {
		const entries = [
			question(1, 'Organize'),
			answerWith(2, { status: 'dismissed' }),
			question(3, 'E agora?'),
			answerWith(4, { status: 'done', revokedLinkCount: 0 }),
		];

		expect(proposalOutcomesOf(entries)).toEqual(['[Card: move 1 item(s) to "Contratos": confirmed and done]']);
	});

	it('says nothing of cards from before a reload, nor of a conversation with no answer yet', () => {
		expect(proposalOutcomesOf([question(1, 'Organize'), answerWith(2, { status: 'earlier' })])).toEqual([]);
		expect(proposalOutcomesOf([question(1, 'Organize')])).toEqual([]);
	});
});

describe('chatEntriesOf', () => {
	it('shows the kept conversation, its cards only to be read', () => {
		let lastId = 0;
		const kept: ReadonlyArray<AssistantEntry> = [
			{ role: 'user', content: 'Organize' },
			{ role: 'assistant', content: 'Preparei a mudança.', proposals: [MOVE] },
		];
		const entries = chatEntriesOf(kept, () => {
			lastId += 1;

			return lastId;
		});

		expect(entries).toEqual([
			{ id: 1, role: 'user', content: 'Organize' },
			{
				id: 3,
				role: 'assistant',
				content: 'Preparei a mudança.',
				toolCalls: [],
				proposals: [{ id: 2, proposal: MOVE, state: { status: 'earlier' } }],
			},
		]);
	});
});
