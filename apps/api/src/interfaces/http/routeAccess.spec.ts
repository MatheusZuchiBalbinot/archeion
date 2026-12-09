import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { z } from 'zod';

import { buildTestApp, SAME_ORIGIN, type TestApp } from '../../test/buildTestApp';
import { SESSION_COOKIE } from './cookies';

type Route = { readonly method: string; readonly path: string };

type Answer = { readonly status: number; readonly code: string };

// What anyone may call without a session: the health check, the report of a screen that broke, the
// steps of an account before it has one, and the pages of a public link (`/api/public/…`). Every
// other route the app serves needs a session; a new open one is added here on purpose.
const OPEN_ROUTES = new Set([
	'GET /api/health',
	'POST /api/client-errors',
	'POST /api/auth/sign-up',
	'POST /api/auth/email-verification',
	'POST /api/auth/sign-in',
	'POST /api/auth/logout',
	'POST /api/auth/password-reset',
	'POST /api/auth/password-reset/confirm',
	'POST /api/auth/email-change/confirm',
	'GET /api/auth/demo',
	'POST /api/auth/demo',
]);
const PUBLIC_LINK_PREFIX = '/api/public/';
// A value for every path parameter: shaped like an id, so only the session decides the answer.
const ANY_ID = '01900000-0000-7000-8000-000000000999';
const METHODS_WITH_BODY = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

const documentSchema = z.object({ paths: z.record(z.string(), z.record(z.string(), z.unknown())) });
const errorSchema = z.object({ error: z.object({ code: z.string() }) });

describe('every route the app serves', () => {
	let testApp: TestApp;
	let routes: ReadonlyArray<Route>;

	beforeAll(async () => {
		testApp = await buildTestApp();
		await testApp.app.ready();
		routes = routesOf(testApp);
	});

	afterAll(async () => {
		await testApp.close();
	});

	function isOpen(route: Route): boolean {
		return OPEN_ROUTES.has(`${route.method} ${route.path}`) || route.path.startsWith(PUBLIC_LINK_PREFIX);
	}

	async function answerOf(route: Route, cookie: string | undefined): Promise<Answer> {
		const headers = cookie === undefined ? SAME_ORIGIN : { ...SAME_ORIGIN, cookie };
		// A body the route would refuse: the session is checked before the body is.
		const payload = METHODS_WITH_BODY.has(route.method) ? { unexpected: 'field' } : undefined;
		const response = await testApp.app.inject({ method: route.method, url: urlOf(route.path), headers, payload });
		const body: unknown = response.body === '' ? null : response.json();

		return { status: response.statusCode, code: errorSchema.safeParse(body).data?.error.code ?? '' };
	}

	// One after another: all at once would pass the process's limit of requests in flight.
	async function answersOf(
		chosen: ReadonlyArray<Route>,
		cookie: string | undefined,
	): Promise<ReadonlyArray<readonly [Route, Answer]>> {
		const answers: Array<readonly [Route, Answer]> = [];

		for (const route of chosen) {
			answers.push([route, await answerOf(route, cookie)]);
		}

		return answers;
	}

	it('are listed, and the open ones all still exist', () => {
		const served = new Set(routes.map((route) => `${route.method} ${route.path}`));

		expect(routes.length).toBeGreaterThan(100);

		for (const open of OPEN_ROUTES) {
			expect(served).toContain(open);
		}
	});

	it('need a session, unless open on purpose, and say so before reading the body', async () => {
		const answers = await answersOf(
			routes.filter((route) => !isOpen(route)),
			undefined,
		);
		const letThrough = answers
			.filter(([, answer]) => answer.status !== 401 || answer.code !== 'unauthorized')
			.map(([route]) => route);

		expect(answers.length).toBeGreaterThan(90);
		expect(letThrough).toEqual([]);
	});

	it('refuse a session cookie the API never handed out', async () => {
		const cookie = `${SESSION_COOKIE}=${'x'.repeat(43)}`;
		const answers = await answersOf(
			routes.filter((route) => !isOpen(route)),
			cookie,
		);
		const letThrough = answers.filter(([, answer]) => answer.status !== 401).map(([route]) => route);

		expect(letThrough).toEqual([]);
	});

	it('leave the open ones open: none asks for a session', async () => {
		const answers = await answersOf(routes.filter(isOpen), undefined);
		const closed = answers.filter(([, answer]) => answer.code === 'unauthorized').map(([route]) => route);

		expect(closed).toEqual([]);
	});
});

function routesOf(testApp: TestApp): ReadonlyArray<Route> {
	const document = documentSchema.parse(testApp.app.swagger());

	return Object.entries(document.paths).flatMap(([path, operations]) =>
		Object.keys(operations).map((method) => ({ method: method.toUpperCase(), path })),
	);
}

function urlOf(path: string): string {
	return path.replace(/\{[^}]+\}/g, ANY_ID);
}
