import { z } from 'zod';

import { FILE_TYPE_POLICY, NODE_ENV } from './constants/archeion';

export type Config = z.output<typeof configSchema>;

export type WorkerConfig = z.output<typeof workerConfigSchema>;

export type LogLevel = Config['logLevel'];

const DEFAULT_PORT = 3000;
const MAX_PORT = 65_535;
// .env.example marks its local-only values with this; production must replace every one.
const PLACEHOLDER_MARKER = 'change-me';
// The sender when none is set: a domain nobody owns (RFC 2606), so production must name its own.
const LOCAL_EMAIL_FROM = 'Archeion <no-reply@archeion.invalid>';

// The worker gets nothing more: a secret it never uses stays out of it, and a change to the API's settings cannot stop
// it from starting.
const rawWorkerConfigSchema = z.object({
	NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
	LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
	DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/ }),
	S3_BUCKET: z.string().min(3),
	// Only for an S3-compatible server (RustFS locally); unset, the SDK talks to AWS itself.
	S3_ENDPOINT: z.url({ protocol: /^https?$/ }).optional(),
	AWS_REGION: z.string().min(1).default('us-east-1'),
	// Read by the AWS SDK itself; listed here only so production can refuse the local placeholder.
	AWS_SECRET_ACCESS_KEY: z.string().min(1).optional(),
	// The app's address: the API checks where requests come from by it, and the emails' links point to it.
	APP_ORIGIN: z.url({ protocol: /^https?$/ }),
	// Mailpit locally. In production SES, through its API with the machine's role (SES_REGION) or its SMTP endpoint.
	// Neither set, each email is only a log line and nobody can confirm an address: production refuses to start so.
	SMTP_URL: z.url({ protocol: /^smtps?$/ }).optional(),
	SES_REGION: z.string().min(1).optional(),
	EMAIL_FROM: z.string().min(3).default(LOCAL_EMAIL_FROM),
	// Draws each day's salt for the owner's hash in the product events, which both processes log.
	EVENTS_SALT_SECRET: z.string().min(32),
});

const rawConfigSchema = rawWorkerConfigSchema.extend({
	// Loopback by default; the container image sets 0.0.0.0.
	HOST: z.string().min(1).default('127.0.0.1'),
	PORT: z.coerce.number().int().min(1).max(MAX_PORT).default(DEFAULT_PORT),
	APP_VERSION: z.string().min(1).default('dev'),
	// Set when CloudFront sends it as a custom origin header: requests carrying it are counted by the viewer's address.
	// Unset, by the connection's, which behind CloudFront is the edge's: production refuses to start without it.
	ORIGIN_SECRET: z.string().min(32).optional(),
	// Whether a request without the secret is refused: the machine's port is open to every CloudFront edge, and so to
	// anyone's distribution pointed at it. On by default in production, which has the secret.
	CLOUDFRONT_ONLY: z.stringbool().optional(),
	// The assistant's model on the Claude API. Unset, the API runs and the assistant says it is off.
	ANTHROPIC_API_KEY: z.string().min(1).optional(),
	ASSISTANT_MODEL: z.string().min(1).default('claude-haiku-5-5'),
	// Files of any other name, kept to be downloaded only. Safe only once the files come from a
	// domain of their own, apart from the app's: off until then.
	DOWNLOAD_ONLY_FILES: z.stringbool().default(false),
	// A dangerous capability, off by default. Production also asks for DEMO_IN_PRODUCTION, so a copied .env cannot turn
	// it on.
	DEMO_MODE: z.stringbool().default(false),
	DEMO_IN_PRODUCTION: z.stringbool().default(false),
});

type RawWorkerConfig = z.infer<typeof rawWorkerConfigSchema>;

type RawConfig = z.infer<typeof rawConfigSchema>;

const configSchema = rawConfigSchema
	.superRefine(checkMailServer)
	.superRefine(checkCloudFrontOnly)
	.superRefine(checkProductionValues)
	.transform(toConfig);

const workerConfigSchema = rawWorkerConfigSchema
	.superRefine(checkMailServer)
	.superRefine(checkWorkerProductionValues)
	.transform(toWorkerConfig);

/** Fails fast when it is invalid. */
export function loadConfig(env: NodeJS.ProcessEnv): Config {
	return parseEnvironment(configSchema, env);
}

export function loadWorkerConfig(env: NodeJS.ProcessEnv): WorkerConfig {
	return parseEnvironment(workerConfigSchema, env);
}

function parseEnvironment<T>(schema: z.ZodType<T>, env: NodeJS.ProcessEnv): T {
	const result = schema.safeParse(env);

	if (!result.success) {
		throw new Error(`Invalid environment:\n${z.prettifyError(result.error)}`);
	}

	return result.data;
}

// One way out for the emails, so which one is used never depends on an order nobody sees.
function checkMailServer(env: RawWorkerConfig, context: z.RefinementCtx): void {
	const hasBothMailServers = env.SES_REGION !== undefined && env.SMTP_URL !== undefined;

	if (hasBothMailServers) {
		context.addIssue({ code: 'custom', path: ['SES_REGION'], message: 'Set SES_REGION or SMTP_URL, not both' });
	}
}

// Without the secret, no request could prove it came through CloudFront.
function checkCloudFrontOnly(env: RawConfig, context: z.RefinementCtx): void {
	const isMissingSecret = env.CLOUDFRONT_ONLY === true && env.ORIGIN_SECRET === undefined;

	if (isMissingSecret) {
		context.addIssue({ code: 'custom', path: ['CLOUDFRONT_ONLY'], message: 'CLOUDFRONT_ONLY needs ORIGIN_SECRET' });
	}
}

// Production refuses placeholders and plain HTTP: a copied .env.example must never go live.
function checkProductionValues(env: RawConfig, context: z.RefinementCtx): void {
	if (env.NODE_ENV !== NODE_ENV.production) {
		return;
	}

	const secrets = { ANTHROPIC_API_KEY: env.ANTHROPIC_API_KEY ?? '', ORIGIN_SECRET: env.ORIGIN_SECRET ?? '' };

	checkWorkerProductionValues(env, context);
	refusePlaceholders(secrets, context);

	if (env.DEMO_MODE && !env.DEMO_IN_PRODUCTION) {
		context.addIssue({
			code: 'custom',
			path: ['DEMO_MODE'],
			message: 'DEMO_MODE in production needs DEMO_IN_PRODUCTION=true as well',
		});
	}

	if (env.ORIGIN_SECRET === undefined) {
		context.addIssue({ code: 'custom', path: ['ORIGIN_SECRET'], message: 'ORIGIN_SECRET is required in production' });
	}
}

// Over TLS from the first byte (SES's API, or `smtps://` on its port 465): the links carry tokens that open accounts.
function checkProductionEmail(env: RawWorkerConfig, context: z.RefinementCtx): void {
	const isSmtpOverTls = env.SMTP_URL?.startsWith('smtps://') ?? false;
	const hasMailServerOverTls = env.SES_REGION !== undefined || isSmtpOverTls;

	if (!hasMailServerOverTls) {
		const message = 'SES_REGION, or SMTP_URL over smtps, is required in production';

		context.addIssue({ code: 'custom', path: ['SMTP_URL'], message });
	}

	if (env.EMAIL_FROM === LOCAL_EMAIL_FROM) {
		context.addIssue({
			code: 'custom',
			path: ['EMAIL_FROM'],
			message: 'EMAIL_FROM must name a sender of your own domain in production',
		});
	}
}

function checkWorkerProductionValues(env: RawWorkerConfig, context: z.RefinementCtx): void {
	if (env.NODE_ENV !== NODE_ENV.production) {
		return;
	}

	const secrets = {
		DATABASE_URL: env.DATABASE_URL,
		AWS_SECRET_ACCESS_KEY: env.AWS_SECRET_ACCESS_KEY ?? '',
		SMTP_URL: env.SMTP_URL ?? '',
		EVENTS_SALT_SECRET: env.EVENTS_SALT_SECRET,
	};

	refusePlaceholders(secrets, context);
	checkProductionEmail(env, context);

	if (!env.APP_ORIGIN.startsWith('https://')) {
		context.addIssue({ code: 'custom', path: ['APP_ORIGIN'], message: 'APP_ORIGIN must use https in production' });
	}
}

function refusePlaceholders(secrets: Readonly<Record<string, string>>, context: z.RefinementCtx): void {
	for (const [name, value] of Object.entries(secrets)) {
		if (value.includes(PLACEHOLDER_MARKER)) {
			context.addIssue({ code: 'custom', path: [name], message: `${name} still has a placeholder value` });
		}
	}
}

function toWorkerConfig(env: RawWorkerConfig) {
	const smtpUrl = env.SMTP_URL === undefined ? null : new URL(env.SMTP_URL);
	const email = { smtpUrl, sesRegion: env.SES_REGION ?? null, from: env.EMAIL_FROM };

	return {
		nodeEnv: env.NODE_ENV,
		logLevel: env.LOG_LEVEL,
		databaseUrl: env.DATABASE_URL,
		storage: storageOf(env),
		appOrigin: new URL(env.APP_ORIGIN).origin,
		email,
		eventsSaltSecret: env.EVENTS_SALT_SECRET,
	};
}

function storageOf(env: RawWorkerConfig) {
	return {
		bucket: env.S3_BUCKET,
		endpoint: env.S3_ENDPOINT === undefined ? null : new URL(env.S3_ENDPOINT),
		region: env.AWS_REGION,
	};
}

function toConfig(env: RawConfig) {
	return {
		...toWorkerConfig(env),
		host: env.HOST,
		port: env.PORT,
		version: env.APP_VERSION,
		assistant: { apiKey: env.ANTHROPIC_API_KEY ?? null, model: env.ASSISTANT_MODEL },
		originSecret: env.ORIGIN_SECRET ?? null,
		isCloudFrontOnly: env.CLOUDFRONT_ONLY ?? env.NODE_ENV === NODE_ENV.production,
		isDemoMode: env.DEMO_MODE,
		fileTypes: env.DOWNLOAD_ONLY_FILES ? FILE_TYPE_POLICY.downloadOnlyToo : FILE_TYPE_POLICY.knownOnly,
	};
}
