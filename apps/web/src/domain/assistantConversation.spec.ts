import { describe, expect, it } from 'vitest';

import { assistantProposalSchema } from '@archeion/shared';

import { messagesForTurn, type ChatEntry } from './assistantConversation';

const FOLDER_ID = '01900000-0000-7000-8000-000000000003';
const FILE_ID = '01900000-0000-7000-8000-000000000020';

function question(id: number, content: string): ChatEntry {
	return { id, role: 'user', content };
}

describe('messagesForTurn', () => {
	it('notes each card of an answer and what became of it', () => {
		const answer: ChatEntry = {
			id: 2,
			role: 'assistant',
			content: 'Preparei a mudança.',
			toolCalls: ['propose_move'],
			proposals: [
				{
					id: 1,
					proposal: assistantProposalSchema.parse({
						kind: 'move',
						reason: 'Junto dos outros',
						nodes: [{ id: FILE_ID, name: 'contrato.pdf', kind: 'file' }],
						destination: { id: FOLDER_ID, name: 'Contratos', isRoot: false },
					}),
					state: { status: 'done' },
				},
			],
		};

		expect(messagesForTurn([question(1, 'Organize'), answer, question(3, 'Obrigado')], 30)).toEqual([
			{ role: 'user', content: 'Organize' },
			{ role: 'assistant', content: 'Preparei a mudança.\n[Card: move 1 item(s) to "Contratos": confirmed and done]' },
			{ role: 'user', content: 'Obrigado' },
		]);
	});

	it('keeps the newest messages that fit, starting with one of the person’s, and leaves out empty answers', () => {
		const silent: ChatEntry = { id: 2, role: 'assistant', content: '', toolCalls: [], proposals: [] };
		const reply: ChatEntry = { id: 4, role: 'assistant', content: 'Oi', toolCalls: [], proposals: [] };
		const entries = [question(1, 'a'), silent, question(3, 'b'), reply, question(5, 'c')];

		expect(messagesForTurn(entries, 3).map((message) => message.content)).toEqual(['b', 'Oi', 'c']);
		expect(messagesForTurn(entries, 2).map((message) => message.content)).toEqual(['c']);
	});
});
