import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import {
	API_PATHS,
	endedSessionsSchema,
	fillPath,
	securityEventPageSchema,
	sessionListSchema,
	type SessionList,
} from '@archeion/shared';

import { createApiActions, type ApiActions, type Person } from '../../../test/apiActions';
import { buildTestApp, type TestApp } from '../../../test/buildTestApp';

describe('account security', () => {
	let testApp: TestApp;
	let actions: ApiActions;
	let ana: Person;

	beforeEach(async () => {
		testApp = await buildTestApp();
		actions = createApiActions(testApp);
		ana = await actions.signInPerson('ana@example.com');
	});

	afterEach(async () => {
		await testApp.close();
	});

	async function sessionsOf(person: Person): Promise<SessionList> {
		return sessionListSchema.parse((await actions.send(person, 'GET', API_PATHS.meSessions)).json());
	}

	it('lists where the person is signed in, marks this session, and ends another one', async () => {
		const otherDevice = await actions.signInPerson('ana@example.com');
		const bruno = await actions.signInPerson('bruno@example.com');
		const listed = await sessionsOf(ana);
		const other = listed.items.find((session) => !session.isCurrent);

		expect(listed.items).toHaveLength(2);
		expect(listed.items.filter((session) => session.isCurrent)).toHaveLength(1);
		expect(JSON.stringify(listed)).not.toContain('token');

		const path = fillPath(API_PATHS.meSession, { sessionId: other?.id ?? '' });

		// Someone else's is a 404, as is one already ended.
		expect((await actions.send(bruno, 'DELETE', path)).statusCode).toBe(404);
		expect((await actions.send(ana, 'DELETE', path)).statusCode).toBe(204);
		expect((await actions.send(ana, 'DELETE', path)).statusCode).toBe(404);
		expect((await actions.send(otherDevice, 'GET', API_PATHS.me)).statusCode).toBe(401);
		expect((await sessionsOf(ana)).items).toHaveLength(1);
	});

	it('names a session, clears the name, and keeps another person’s and an ended one out of reach', async () => {
		const phone = await actions.signInPerson('ana@example.com');
		const bruno = await actions.signInPerson('bruno@example.com');
		const listed = await sessionsOf(ana);
		const other = listed.items.find((session) => !session.isCurrent);
		const path = fillPath(API_PATHS.meSession, { sessionId: other?.id ?? '' });

		expect(listed.items.map((session) => session.label)).toEqual([null, null]);
		expect((await actions.send(ana, 'PATCH', path, { label: '  celular do trabalho  ' })).statusCode).toBe(204);
		expect((await sessionsOf(phone)).items.find((session) => session.isCurrent)?.label).toBe('celular do trabalho');
		expect((await actions.send(bruno, 'PATCH', path, { label: 'meu' })).statusCode).toBe(404);
		expect((await actions.send(ana, 'PATCH', path, { label: 'x'.repeat(61) })).statusCode).toBe(400);
		expect((await actions.send(ana, 'PATCH', path, { label: null })).statusCode).toBe(204);
		expect((await sessionsOf(ana)).items.map((session) => session.label)).toEqual([null, null]);

		await actions.send(ana, 'DELETE', path);

		expect((await actions.send(ana, 'PATCH', path, { label: 'velho' })).statusCode).toBe(404);
	});

	it('ends every other session at once, keeping this one and nobody else’s', async () => {
		const laptop = await actions.signInPerson('ana@example.com');
		const phone = await actions.signInPerson('ana@example.com');
		const bruno = await actions.signInPerson('bruno@example.com');
		const response = await actions.send(ana, 'DELETE', API_PATHS.meOtherSessions);

		expect(endedSessionsSchema.parse(response.json())).toEqual({ ended: 2 });
		expect((await actions.send(ana, 'GET', API_PATHS.me)).statusCode).toBe(200);
		expect((await actions.send(laptop, 'GET', API_PATHS.me)).statusCode).toBe(401);
		expect((await actions.send(phone, 'GET', API_PATHS.me)).statusCode).toBe(401);
		expect((await actions.send(bruno, 'GET', API_PATHS.me)).statusCode).toBe(200);
		expect((await sessionsOf(ana)).items).toHaveLength(1);
	});

	it('shows the person’s own security trail, newest first, a page at a time', async () => {
		const bruno = await actions.signInPerson('bruno@example.com');
		const otherDevice = await actions.signInPerson('ana@example.com');
		const other = (await sessionsOf(ana)).items.find((session) => !session.isCurrent);

		await actions.send(ana, 'DELETE', fillPath(API_PATHS.meSession, { sessionId: other?.id ?? '' }));

		const first = securityEventPageSchema.parse(
			(await actions.send(ana, 'GET', `${API_PATHS.meSecurityEvents}?limit=2`)).json(),
		);
		const rest = securityEventPageSchema.parse(
			(await actions.send(ana, 'GET', `${API_PATHS.meSecurityEvents}?limit=2&cursor=${first.nextCursor ?? ''}`)).json(),
		);
		const brunos = securityEventPageSchema.parse((await actions.send(bruno, 'GET', API_PATHS.meSecurityEvents)).json());

		expect(first.items.map((event) => event.action)).toEqual(['session_ended', 'sign_in']);
		expect(rest).toMatchObject({ items: [{ action: 'sign_in' }], nextCursor: null });
		expect(brunos.items.map((event) => event.action)).toEqual(['sign_in']);
		expect(otherDevice.id).toBe(ana.id);
		expect((await actions.send(ana, 'GET', `${API_PATHS.meSecurityEvents}?cursor=nao-e-um-cursor`)).statusCode).toBe(
			400,
		);
	});
});
