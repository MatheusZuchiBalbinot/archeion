import type { FastifyInstance, LightMyRequestResponse } from 'fastify';
import { afterEach, describe, expect, it } from 'vitest';

import {
	API_PATHS,
	assistantConversationSchema,
	demoAvailabilitySchema,
	fillPath,
	meResponseSchema,
} from '@archeion/shared';

import { buildResetDemo } from '../../../composition';
import { FILE_TYPE_POLICY } from '../../../constants/archeion';
import { unavailableAssistantModel } from '../../../infrastructure/ai/unavailableAssistantModel';
import { createArgon2PasswordHasher } from '../../../infrastructure/security/argon2PasswordHasher';
import { createApiActions, errorCodeOf, type Person } from '../../../test/apiActions';
import { buildTestApp, QUIET_FAILURE_LOG, readCookie, SAME_ORIGIN, type TestApp } from '../../../test/buildTestApp';
import { createScriptedAssistant, SCRIPTED_REPLY } from '../../../test/scriptedAssistantModel';
import { SESSION_COOKIE } from '../cookies';
import { OPEN_TO_DEMO } from '../demoGuard';

const DEMO_ON = { DEMO_MODE: 'true' };
const ONE_DAY_SECONDS = 86_400;
const WRITE_METHODS = ['POST', 'PUT', 'PATCH', 'DELETE'] as const;

type WriteMethod = (typeof WRITE_METHODS)[number];

// "METHOD /api/..." as the guard keys its list, against the routes the app registered.
function hasRoute(app: FastifyInstance, entry: string): boolean {
	const [method = '', url = ''] = entry.split(' ');

	return isWriteMethod(method) && app.hasRoute({ method, url });
}

function isWriteMethod(method: string): method is WriteMethod {
	return WRITE_METHODS.some((writeMethod) => writeMethod === method);
}

describe('the shared demonstration', () => {
	let testApp: TestApp;

	afterEach(async () => {
		await testApp.close();
	});

	function startDemo(): Promise<LightMyRequestResponse> {
		return testApp.app.inject({ method: 'POST', url: API_PATHS.demo, headers: SAME_ORIGIN });
	}

	async function openDemo(): Promise<Person> {
		const response = await startDemo();

		expect(response.statusCode).toBe(204);

		const cookie = `${SESSION_COOKIE}=${readCookie(response, SESSION_COOKIE)}`;
		const me = meResponseSchema.parse(
			(await testApp.app.inject({ method: 'GET', url: API_PATHS.me, headers: { cookie } })).json(),
		);

		expect(me.isDemo).toBe(true);

		return { id: me.id, cookie, rootFolderId: me.rootFolderId };
	}

	it('is off by default: the entry says so and starting one answers 404', async () => {
		testApp = await buildTestApp();

		const availability = await testApp.app.inject({ method: 'GET', url: API_PATHS.demo });
		const response = await startDemo();
		const ana = await createApiActions(testApp).signInPerson('ana@example.com');
		const me = meResponseSchema.parse(
			(await testApp.app.inject({ method: 'GET', url: API_PATHS.me, headers: { cookie: ana.cookie } })).json(),
		);

		expect(demoAvailabilitySchema.parse(availability.json())).toEqual({ isAvailable: false });
		expect(response.statusCode).toBe(404);
		expect(me.isDemo).toBe(false);
	});

	it('opens the same demonstration account for everyone, with no password', async () => {
		testApp = await buildTestApp({}, undefined, DEMO_ON);

		const availability = await testApp.app.inject({ method: 'GET', url: API_PATHS.demo });
		const first = await openDemo();
		const second = await openDemo();

		expect(demoAvailabilitySchema.parse(availability.json())).toEqual({ isAvailable: true });
		expect(second.id).toBe(first.id);
		expect(second.cookie).not.toBe(first.cookie);
	});

	it('refuses a start from another site', async () => {
		testApp = await buildTestApp({}, undefined, DEMO_ON);

		const response = await testApp.app.inject({
			method: 'POST',
			url: API_PATHS.demo,
			headers: { origin: 'https://evil.example' },
		});

		expect(response.statusCode).toBe(403);
	});

	it('creates nothing public, and lets no visitor end the account or the others’ sessions', async () => {
		testApp = await buildTestApp({}, undefined, DEMO_ON);

		const actions = createApiActions(testApp);
		const demo = await openDemo();
		const folder = await actions.createFolder(demo, demo.rootFolderId, 'Caixa de entrada');
		const refused = [
			await actions.send(demo, 'POST', fillPath(API_PATHS.folderUploadLinks, { folderId: folder.id }), {
				expiresInSeconds: ONE_DAY_SECONDS,
			}),
			await actions.send(demo, 'POST', fillPath(API_PATHS.fileShareLinks, { fileId: folder.id }), {
				expiresInSeconds: ONE_DAY_SECONDS,
			}),
			await actions.send(demo, 'POST', fillPath(API_PATHS.collectionAlbumLinks, { collectionId: folder.id }), {
				expiresInSeconds: ONE_DAY_SECONDS,
			}),
			await actions.send(demo, 'POST', fillPath(API_PATHS.folderFolderLinks, { folderId: folder.id }), {
				expiresInSeconds: ONE_DAY_SECONDS,
			}),
			await actions.send(demo, 'DELETE', API_PATHS.me, { confirmation: 'x' }),
			await actions.send(demo, 'POST', API_PATHS.signOutEverywhere),
			await actions.send(demo, 'DELETE', API_PATHS.meOtherSessions),
			await actions.send(demo, 'DELETE', fillPath(API_PATHS.meSession, { sessionId: folder.id })),
			await actions.send(demo, 'PATCH', fillPath(API_PATHS.meSession, { sessionId: folder.id }), { label: 'Minha' }),
			await actions.send(demo, 'POST', fillPath(API_PATHS.shareLinkRevoke, { linkId: folder.id })),
		];

		expect(refused.map(errorCodeOf)).toEqual(Array.from(refused, () => 'demo_restricted'));
	});

	// The list is what keeps a new route closed: an entry that names no route would open nothing and
	// only hide that the list went stale.
	it('opens to the demonstration only routes that exist', async () => {
		testApp = await buildTestApp({}, undefined, DEMO_ON);

		const missing = [...OPEN_TO_DEMO].filter((entry) => !hasRoute(testApp.app, entry));

		expect(missing).toEqual([]);
	});

	it('leaves a person’s own account as it was', async () => {
		testApp = await buildTestApp({}, undefined, DEMO_ON);

		const actions = createApiActions(testApp);
		const ana = await actions.signInPerson('ana@example.com');
		const folder = await actions.createFolder(ana, ana.rootFolderId, 'Caixa de entrada');
		const created = await actions.send(ana, 'POST', fillPath(API_PATHS.folderUploadLinks, { folderId: folder.id }), {
			expiresInSeconds: ONE_DAY_SECONDS,
		});

		expect(created.statusCode).toBe(201);
	});

	// Every visitor is the same account: the assistant keeps one conversation per visit, never one for all.
	it('keeps each visitor’s conversation with the assistant to their own visit', async () => {
		testApp = await buildTestApp({}, createScriptedAssistant([]).model, DEMO_ON);

		const actions = createApiActions(testApp);
		const first = await openDemo();
		const second = await openDemo();

		await actions.send(first, 'POST', API_PATHS.assistantMessages, {
			message: 'Onde está meu contrato?',
			timeZone: 'UTC',
		});

		const firstSees = assistantConversationSchema.parse(
			(await actions.send(first, 'GET', API_PATHS.assistantConversation)).json(),
		);
		const secondSees = assistantConversationSchema.parse(
			(await actions.send(second, 'GET', API_PATHS.assistantConversation)).json(),
		);

		expect(firstSees.entries.map((entry) => entry.content)).toEqual(['Onde está meu contrato?', SCRIPTED_REPLY]);
		expect(secondSees.entries).toEqual([]);
		expect((await actions.send(second, 'DELETE', API_PATHS.assistantConversation)).statusCode).toBe(204);
	});

	it('starts over at a reset: every visitor signed out, and only the sample drive left', async () => {
		testApp = await buildTestApp({}, undefined, DEMO_ON);

		const actions = createApiActions(testApp);
		const visitor = await openDemo();

		await actions.createFolder(visitor, visitor.rootFolderId, 'Coisas de um visitante');

		const resetDemo = buildResetDemo({
			pool: testApp.database.pool,
			passwords: createArgon2PasswordHasher(),
			storage: testApp.storage.storage,
			signer: testApp.storage.signer,
			assistantModel: unavailableAssistantModel,
			productEvents: { record: () => undefined },
			failureLog: QUIET_FAILURE_LOG,
			fileTypes: FILE_TYPE_POLICY.knownOnly,
		});
		const fresh = await resetDemo('test-reset');
		const next = await openDemo();
		const names = await actions.listNames(next, next.rootFolderId);

		expect(
			(await testApp.app.inject({ method: 'GET', url: API_PATHS.me, headers: { cookie: visitor.cookie } })).statusCode,
		).toBe(401);
		expect(next.id).toBe(fresh.id);
		expect(next.id).not.toBe(visitor.id);
		expect(names).not.toContain('folder:Coisas de um visitante');
		expect(names).toEqual(expect.arrayContaining(['folder:Finanças', 'file:Roteiro Lisboa 2025.md']));
	}, 60_000);
});
