import { describe, expect, it } from 'vitest';

import { loadConfig, loadWorkerConfig } from './config';

const REQUIRED_ENV = {
	DATABASE_URL: 'postgres://archeion_app:secret@127.0.0.1:5432/archeion',
	APP_ORIGIN: 'http://localhost:5173',
	OIDC_ISSUER_URL: 'http://localhost:5556/dex',
	OIDC_CLIENT_ID: 'archeion-local',
	OIDC_CLIENT_SECRET: 'change-me-local-oidc-client-secret',
	S3_BUCKET: 'archeion-files-local',
	EVENTS_SALT_SECRET: 'change-me-local-events-salt-secret-0000',
};

// What the worker reads: the database, the storage and how much to log, never the API's secrets.
const WORKER_ENV = {
	DATABASE_URL: 'postgres://archeion_app:secret@127.0.0.1:5432/archeion',
	S3_BUCKET: 'archeion-files-local',
};

const PRODUCTION_WORKER_ENV = {
	NODE_ENV: 'production',
	DATABASE_URL: 'postgres://archeion_app:a-real-password@db.internal:5432/archeion',
	S3_BUCKET: 'archeion-files-prod',
};

const PRODUCTION_ENV = {
	NODE_ENV: 'production',
	DATABASE_URL: 'postgres://archeion_app:a-real-password@db.internal:5432/archeion',
	APP_ORIGIN: 'https://d123.cloudfront.net',
	OIDC_ISSUER_URL: 'https://cognito-idp.us-east-1.amazonaws.com/us-east-1_abc',
	OIDC_CLIENT_ID: 'client',
	OIDC_CLIENT_SECRET: 'a-real-secret',
	S3_BUCKET: 'archeion-files-prod',
	EVENTS_SALT_SECRET: 'a-real-events-salt-secret-of-32-characters',
	ORIGIN_SECRET: 'a-real-origin-secret-of-32-characters-long',
};

describe('loadConfig', () => {
	it('applies the defaults around the required variables', () => {
		const config = loadConfig(REQUIRED_ENV);

		expect(config).toMatchObject({ nodeEnv: 'development', host: '127.0.0.1', port: 3000, logLevel: 'info', version: 'dev' });
	});

	it('derives the sign-in callback from the app origin', () => {
		const config = loadConfig({ ...REQUIRED_ENV, APP_ORIGIN: 'http://localhost:5173/some/path' });

		expect(config.appOrigin).toBe('http://localhost:5173');
		expect(config.oidc.redirectUri.href).toBe('http://localhost:5173/api/auth/callback');
	});

	it("ends the provider's session only with its logout address, which must be https, coming back to the sign-in page", () => {
		const logoutUrl = 'https://archeion.auth.us-east-1.amazoncognito.com/logout';
		const config = loadConfig({ ...REQUIRED_ENV, OIDC_LOGOUT_URL: logoutUrl });

		expect(loadConfig(REQUIRED_ENV).oidc.logoutUrl).toBeNull();
		expect(config.oidc.logoutUrl?.href).toBe(logoutUrl);
		expect(config.oidc.postLogoutUri.href).toBe('http://localhost:5173/sign-in');
		expect(() => loadConfig({ ...REQUIRED_ENV, OIDC_LOGOUT_URL: 'http://archeion.example/logout' })).toThrow(/OIDC_LOGOUT_URL/);
	});

	it.each(Object.keys(REQUIRED_ENV))('fails without %s', (name) => {
		const env: Record<string, string> = { ...REQUIRED_ENV };

		delete env[name];

		expect(() => loadConfig(env)).toThrow(new RegExp(name));
	});

	it('talks to AWS itself without an endpoint, and to the given server with one', () => {
		const withoutEndpoint = loadConfig(REQUIRED_ENV);
		const withEndpoint = loadConfig({ ...REQUIRED_ENV, S3_ENDPOINT: 'http://127.0.0.1:9000' });

		expect(withoutEndpoint.storage).toEqual({ bucket: 'archeion-files-local', endpoint: null, region: 'us-east-1' });
		expect(withEndpoint.storage.endpoint?.href).toBe('http://127.0.0.1:9000/');
	});

	it.each(['0', '65536', 'abc', '80.5'])('rejects the port %s', (port) => {
		expect(() => loadConfig({ ...REQUIRED_ENV, PORT: port })).toThrow(/PORT/);
	});

	it('rejects a database URL that is not Postgres', () => {
		expect(() => loadConfig({ ...REQUIRED_ENV, DATABASE_URL: 'mysql://localhost/archeion' })).toThrow(/DATABASE_URL/);
	});

	it('counts by the viewer’s address only with an origin secret long enough to guess at no cost', () => {
		expect(loadConfig(REQUIRED_ENV).originSecret).toBeNull();
		expect(() => loadConfig({ ...REQUIRED_ENV, ORIGIN_SECRET: 'short' })).toThrow(/ORIGIN_SECRET/);
	});

	it('accepts a production environment without placeholders, over https', () => {
		expect(loadConfig(PRODUCTION_ENV).nodeEnv).toBe('production');
	});

	// Behind CloudFront the connection's address is the edge's: without the secret every limiter "per IP"
	// would count all of a region's visitors together.
	it('refuses a production environment without the origin secret', () => {
		const { ORIGIN_SECRET: _originSecret, ...withoutSecret } = PRODUCTION_ENV;

		expect(() => loadConfig(withoutSecret)).toThrow(/ORIGIN_SECRET is required/);
	});

	// The demonstration opens an account without the identity provider: never by a copied .env alone.
	it('refuses the demonstration in production unless it is asked for twice', () => {
		expect(loadConfig(PRODUCTION_ENV).isDemoMode).toBe(false);
		expect(() => loadConfig({ ...PRODUCTION_ENV, DEMO_MODE: 'true' })).toThrow(/DEMO_IN_PRODUCTION/);
		expect(loadConfig({ ...PRODUCTION_ENV, DEMO_MODE: 'true', DEMO_IN_PRODUCTION: 'true' }).isDemoMode).toBe(true);
	});

	it.each([
		['OIDC_CLIENT_SECRET', 'change-me-local-oidc-client-secret'],
		['DATABASE_URL', 'postgres://archeion_app:change-me-local-app-password@db:5432/archeion'],
		['AWS_SECRET_ACCESS_KEY', 'change-me-local-storage-secret'],
		['EVENTS_SALT_SECRET', 'change-me-local-events-salt-secret-0000'],
	])('refuses the placeholder of %s in production', (name, value) => {
		expect(() => loadConfig({ ...PRODUCTION_ENV, [name]: value })).toThrow(new RegExp(`${name} still has a placeholder`));
	});

	it.each([
		['APP_ORIGIN', 'http://d123.cloudfront.net'],
		['OIDC_ISSUER_URL', 'http://localhost:5556/dex'],
	])('refuses plain http for %s in production', (name, value) => {
		expect(() => loadConfig({ ...PRODUCTION_ENV, [name]: value })).toThrow(new RegExp(`${name} must use https`));
	});
});

describe('loadWorkerConfig', () => {
	it('starts without the sign-in, the app origin or the secrets only the API uses', () => {
		const config = loadWorkerConfig(WORKER_ENV);

		expect(config).toEqual({
			nodeEnv: 'development',
			logLevel: 'info',
			databaseUrl: WORKER_ENV.DATABASE_URL,
			storage: { bucket: 'archeion-files-local', endpoint: null, region: 'us-east-1' },
		});
	});

	it.each(Object.keys(WORKER_ENV))('fails without %s', (name) => {
		const env: Record<string, string> = { ...WORKER_ENV };

		delete env[name];

		expect(() => loadWorkerConfig(env)).toThrow(new RegExp(name));
	});

	it('accepts a production environment without the origin secret, which only the API counts by', () => {
		expect(loadWorkerConfig(PRODUCTION_WORKER_ENV).nodeEnv).toBe('production');
	});

	it.each([
		['DATABASE_URL', 'postgres://archeion_app:change-me-local-app-password@db:5432/archeion'],
		['AWS_SECRET_ACCESS_KEY', 'change-me-local-storage-secret'],
	])('refuses the placeholder of %s in production', (name, value) => {
		expect(() => loadWorkerConfig({ ...PRODUCTION_WORKER_ENV, [name]: value })).toThrow(new RegExp(`${name} still has a placeholder`));
	});
});
