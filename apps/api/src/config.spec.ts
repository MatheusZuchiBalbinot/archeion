import { describe, expect, it } from 'vitest';

import { loadConfig, loadWorkerConfig } from './config';

const REQUIRED_ENV = {
	DATABASE_URL: 'postgres://archeion_app:secret@127.0.0.1:5432/archeion',
	APP_ORIGIN: 'http://localhost:5173',
	S3_BUCKET: 'archeion-files-local',
	EVENTS_SALT_SECRET: 'change-me-local-events-salt-secret-0000',
};

// What the worker reads: the database, the storage, the emails and the product events, never the
// API's own secrets.
const WORKER_ENV = {
	DATABASE_URL: 'postgres://archeion_app:secret@127.0.0.1:5432/archeion',
	APP_ORIGIN: 'http://localhost:5173',
	S3_BUCKET: 'archeion-files-local',
	EVENTS_SALT_SECRET: 'change-me-local-events-salt-secret-0000',
};

const PRODUCTION_WORKER_ENV = {
	NODE_ENV: 'production',
	DATABASE_URL: 'postgres://archeion_app:a-real-password@db.internal:5432/archeion',
	APP_ORIGIN: 'https://d123.cloudfront.net',
	SMTP_URL: 'smtps://a-real-user:a-real-password@email-smtp.us-east-1.amazonaws.com:465',
	EMAIL_FROM: 'Archeion <no-reply@archeion.example>',
	S3_BUCKET: 'archeion-files-prod',
	EVENTS_SALT_SECRET: 'a-real-events-salt-secret-of-32-characters',
};

const PRODUCTION_ENV = {
	NODE_ENV: 'production',
	DATABASE_URL: 'postgres://archeion_app:a-real-password@db.internal:5432/archeion',
	APP_ORIGIN: 'https://d123.cloudfront.net',
	SMTP_URL: 'smtps://a-real-user:a-real-password@email-smtp.us-east-1.amazonaws.com:465',
	EMAIL_FROM: 'Archeion <no-reply@archeion.example>',
	S3_BUCKET: 'archeion-files-prod',
	EVENTS_SALT_SECRET: 'a-real-events-salt-secret-of-32-characters',
	ORIGIN_SECRET: 'a-real-origin-secret-of-32-characters-long',
};

describe('loadConfig', () => {
	it('applies the defaults around the required variables', () => {
		const config = loadConfig(REQUIRED_ENV);

		expect(config).toMatchObject({
			nodeEnv: 'development',
			host: '127.0.0.1',
			port: 3000,
			logLevel: 'info',
			version: 'dev',
		});
	});

	it('keeps only the origin of the app, where the links of the emails point', () => {
		const config = loadConfig({ ...REQUIRED_ENV, APP_ORIGIN: 'http://localhost:5173/some/path' });

		expect(config.appOrigin).toBe('http://localhost:5173');
	});

	it('sends no email without a mail server, from a sender of no one’s domain', () => {
		const email = { smtpUrl: null, sesRegion: null, from: 'Archeion <no-reply@archeion.invalid>' };

		expect(loadConfig(REQUIRED_ENV).email).toEqual(email);
	});

	it('takes a mail server over smtp or smtps, and nothing else', () => {
		const config = loadConfig({
			...REQUIRED_ENV,
			SMTP_URL: 'smtp://127.0.0.1:1025',
			EMAIL_FROM: 'Drive <drive@example.com>',
		});

		expect(config.email.smtpUrl?.href).toBe('smtp://127.0.0.1:1025');
		expect(config.email.from).toBe('Drive <drive@example.com>');
		expect(() => loadConfig({ ...REQUIRED_ENV, SMTP_URL: 'http://127.0.0.1:1025' })).toThrow(/SMTP_URL/);
	});

	it('takes SES through its API, in the region given', () => {
		const config = loadConfig({ ...REQUIRED_ENV, SES_REGION: 'us-east-2' });

		expect(config.email).toMatchObject({ smtpUrl: null, sesRegion: 'us-east-2' });
	});

	it('refuses two mail servers at once', () => {
		const env = { ...REQUIRED_ENV, SES_REGION: 'us-east-2', SMTP_URL: 'smtp://127.0.0.1:1025' };

		expect(() => loadConfig(env)).toThrow(/Set SES_REGION or SMTP_URL, not both/);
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

	// The demonstration opens an account without a password: never by a copied .env alone.
	it('refuses the demonstration in production unless it is asked for twice', () => {
		expect(loadConfig(PRODUCTION_ENV).isDemoMode).toBe(false);
		expect(() => loadConfig({ ...PRODUCTION_ENV, DEMO_MODE: 'true' })).toThrow(/DEMO_IN_PRODUCTION/);
		expect(loadConfig({ ...PRODUCTION_ENV, DEMO_MODE: 'true', DEMO_IN_PRODUCTION: 'true' }).isDemoMode).toBe(true);
	});

	// Without a mail server nobody could confirm an address; over plain SMTP the links could be read
	// on the way.
	it.each([
		['without', undefined],
		['over plain smtp', 'smtp://email-smtp.us-east-1.amazonaws.com:587'],
	])('refuses a production environment %s a mail server over TLS', (_case, smtpUrl) => {
		const { SMTP_URL: _smtpUrl, ...withoutSmtp } = PRODUCTION_ENV;
		const env = smtpUrl === undefined ? withoutSmtp : { ...withoutSmtp, SMTP_URL: smtpUrl };

		expect(() => loadConfig(env)).toThrow(/SES_REGION, or SMTP_URL over smtps, is required in production/);
	});

	it('accepts SES through its API in production, without an SMTP server', () => {
		const { SMTP_URL: _smtpUrl, ...withoutSmtp } = PRODUCTION_ENV;

		expect(loadConfig({ ...withoutSmtp, SES_REGION: 'us-east-2' }).email.sesRegion).toBe('us-east-2');
	});

	it('answers only what comes through CloudFront in production', () => {
		expect(loadConfig(PRODUCTION_ENV).isCloudFrontOnly).toBe(true);
	});

	it('refuses CloudFront-only without the secret that proves it', () => {
		expect(() => loadConfig({ ...REQUIRED_ENV, CLOUDFRONT_ONLY: 'true' })).toThrow(
			/CLOUDFRONT_ONLY needs ORIGIN_SECRET/,
		);
	});

	it('refuses the local sender in production', () => {
		const { EMAIL_FROM: _emailFrom, ...withoutSender } = PRODUCTION_ENV;

		expect(() => loadConfig(withoutSender)).toThrow(/EMAIL_FROM must name a sender/);
	});

	it.each([
		['SMTP_URL', 'smtps://archeion:change-me-local-smtp-password@email-smtp.us-east-1.amazonaws.com:465'],
		['DATABASE_URL', 'postgres://archeion_app:change-me-local-app-password@db:5432/archeion'],
		['AWS_SECRET_ACCESS_KEY', 'change-me-local-storage-secret'],
		['EVENTS_SALT_SECRET', 'change-me-local-events-salt-secret-0000'],
	])('refuses the placeholder of %s in production', (name, value) => {
		expect(() => loadConfig({ ...PRODUCTION_ENV, [name]: value })).toThrow(
			new RegExp(`${name} still has a placeholder`),
		);
	});

	it('refuses plain http for the app in production', () => {
		expect(() => loadConfig({ ...PRODUCTION_ENV, APP_ORIGIN: 'http://d123.cloudfront.net' })).toThrow(
			/APP_ORIGIN must use https/,
		);
	});
});

describe('loadWorkerConfig', () => {
	it('starts without the secrets only the API uses, with what the emails and the product events need', () => {
		const config = loadWorkerConfig(WORKER_ENV);

		expect(config).toEqual({
			nodeEnv: 'development',
			logLevel: 'info',
			databaseUrl: WORKER_ENV.DATABASE_URL,
			storage: { bucket: 'archeion-files-local', endpoint: null, region: 'us-east-1' },
			appOrigin: 'http://localhost:5173',
			email: { smtpUrl: null, sesRegion: null, from: 'Archeion <no-reply@archeion.invalid>' },
			eventsSaltSecret: WORKER_ENV.EVENTS_SALT_SECRET,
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
		['EVENTS_SALT_SECRET', 'change-me-local-events-salt-secret-0000'],
	])('refuses the placeholder of %s in production', (name, value) => {
		expect(() => loadWorkerConfig({ ...PRODUCTION_WORKER_ENV, [name]: value })).toThrow(
			new RegExp(`${name} still has a placeholder`),
		);
	});

	it('refuses to send the emails without a mail server over smtps in production', () => {
		const { SMTP_URL: _smtpUrl, ...withoutMailServer } = PRODUCTION_WORKER_ENV;

		expect(() => loadWorkerConfig(withoutMailServer)).toThrow(
			/SES_REGION, or SMTP_URL over smtps, is required in production/,
		);
	});
});
