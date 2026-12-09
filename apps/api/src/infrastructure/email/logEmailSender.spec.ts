import { describe, expect, it } from 'vitest';

import { nodeIdSchema } from '@archeion/shared';

import { createLogEmailSender } from './logEmailSender';

const HOME = {
	id: nodeIdSchema.parse('01900000-0000-7000-8000-000000000003'),
	name: 'Documentos da Ana',
	isRoot: false,
};
const AT = new Date('2026-11-15T08:00:00.000Z');

describe('the email sender that only logs', () => {
	it('logs what the email would count, without the address nor any name', async () => {
		const lines: Array<Record<string, unknown>> = [];
		const emails = createLogEmailSender({ info: (fields) => lines.push({ ...fields }) });
		const received = { kind: 'filesReceived', folder: HOME, count: 2, at: AT } as const;

		await emails.sendActivityDigest({ to: 'ana@example.com', since: AT, happened: [received, received], upcoming: [] });

		expect(lines).toEqual([{ email: 'activity_digest', happened: { filesReceived: 2 }, upcoming: {} }]);
		expect(JSON.stringify(lines)).not.toMatch(/ana|Documentos/);
	});
});
