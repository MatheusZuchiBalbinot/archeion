import { describe, expect, it } from 'vitest';
import { z } from 'zod';

import { nodeIdSchema } from '@archeion/shared';

import { parseToolInput, toolInputSchemaOf } from './toolInput';

describe('toolInputSchemaOf', () => {
	it('tells the model the shape the tool validates, from the same schema', () => {
		const schema = z.object({
			fileId: nodeIdSchema.describe('The id of the file.'),
			kind: z.enum(['any', 'invoice']).describe('Only this kind.'),
			part: z.number().int().min(1).describe('Which part, from 1.'),
			nodeIds: z.array(nodeIdSchema).min(1).max(20).describe('The ids.'),
		});

		expect(toolInputSchemaOf(schema)).toEqual({
			type: 'object',
			properties: {
				fileId: { type: 'string', description: 'The id of the file.' },
				kind: { type: 'string', description: 'Only this kind.', enum: ['any', 'invoice'] },
				part: { type: 'integer', description: 'Which part, from 1.', minimum: 1 },
				nodeIds: { type: 'array', description: 'The ids.', items: { type: 'string' }, maxItems: 20 },
			},
			required: ['fileId', 'kind', 'part', 'nodeIds'],
			additionalProperties: false,
		});
	});

	it('refuses a field without a description, which the model would have to guess', () => {
		expect(() => toolInputSchemaOf(z.object({ query: z.string() }))).toThrow(/query/);
	});

	it('refuses a field the model cannot be told about', () => {
		expect(() => toolInputSchemaOf(z.object({ at: z.date().describe('When.') }))).toThrow(/at/);
	});
});

describe('parseToolInput', () => {
	const schema = z.object({ part: z.number().int().min(1) });

	it('hands the tool what the schema read', () => {
		expect(parseToolInput(schema, { part: 2 })).toEqual({ success: true, data: { part: 2 } });
	});

	it('tells the model what was wrong, so it can call again', () => {
		const parsed = parseToolInput(schema, { part: 0 });

		expect(parsed).toEqual({ success: false, problem: expect.stringMatching(/^invalid input: .*part/s) });
	});
});
