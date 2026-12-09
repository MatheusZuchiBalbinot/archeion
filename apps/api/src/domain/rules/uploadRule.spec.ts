import { describe, expect, it } from 'vitest';

import { nodeIdSchema, ruleIdSchema } from '@archeion/shared';

import { firstMatchingRule, type UploadRule } from './uploadRule';

const FINANCES = nodeIdSchema.parse('01900000-0000-7000-8000-000000000010');
const PHOTOS = nodeIdSchema.parse('01900000-0000-7000-8000-000000000011');

function rule(id: string, overrides: Partial<UploadRule>): UploadRule {
	return {
		id: ruleIdSchema.parse(id),
		nameContains: 'nota fiscal',
		fileType: null,
		destinationId: FINANCES,
		isEnabled: true,
		...overrides,
	};
}

describe('firstMatchingRule', () => {
	const invoices = rule('01900000-0000-7000-8000-0000000000d1', {});
	const trips = rule('01900000-0000-7000-8000-0000000000d2', {
		nameContains: 'viagem',
		fileType: 'image',
		destinationId: PHOTOS,
	});

	it('matches the words in the name whatever their case and accents', () => {
		expect(firstMatchingRule([invoices], { name: 'Nota Fiscal Março.pdf', contentType: 'application/pdf' })).toBe(
			invoices,
		);
		expect(
			firstMatchingRule([rule('01900000-0000-7000-8000-0000000000d3', { nameContains: 'março' })], {
				name: 'contas MARCO.pdf',
				contentType: 'application/pdf',
			}),
		).not.toBeNull();
		expect(firstMatchingRule([invoices], { name: 'nota_fiscal.pdf', contentType: 'application/pdf' })).toBeNull();
	});

	it('asks for the kind of file when the rule names one, and skips a disabled rule', () => {
		expect(firstMatchingRule([trips], { name: 'viagem.jpg', contentType: 'image/jpeg' })).toBe(trips);
		expect(firstMatchingRule([trips], { name: 'viagem.pdf', contentType: 'application/pdf' })).toBeNull();
		expect(
			firstMatchingRule([{ ...invoices, isEnabled: false }], {
				name: 'nota fiscal.pdf',
				contentType: 'application/pdf',
			}),
		).toBeNull();
	});

	it('takes the first match in the order given', () => {
		const second = rule('01900000-0000-7000-8000-0000000000d4', { destinationId: PHOTOS });

		expect(firstMatchingRule([invoices, second], { name: 'nota fiscal.pdf', contentType: 'application/pdf' })).toBe(
			invoices,
		);
	});
});
