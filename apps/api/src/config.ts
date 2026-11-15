import { z } from 'zod';

import { API_PATHS, WEB_ROUTES } from '@archeion/shared';

import { NODE_ENV } from './constants/archeion';

export type Config = z.output<typeof configSchema>;

export type LogLevel = Config['logLevel'];

const DEFAULT_PORT = 3000;
const MAX_PORT = 65_535;
// .env.example marks its local-only values with this; production must replace every one.
const PLACEHOLDER_MARKER = 'change-me';

const rawConfigSchema = z.object({
	NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
	// Loopback by default; the container image sets 0.0.0.0.
	HOST: z.string().min(1).default('127.0.0.1'),
	PORT: z.coerce.number().int().min(1).max(MAX_PORT).default(DEFAULT_PORT),
	LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
	APP_VERSION: z.string().min(1).default('dev'),
	DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/ }),
	APP_ORIGIN: z.url({ protocol: /^https?$/ }),
	OIDC_ISSUER_URL: z.url({ protocol: /^https?$/ }),
	OIDC_CLIENT_ID: z.string().min(1),
	OIDC_CLIENT_SECRET: z.string().min(1),
	// The provider's own logout address when its discovery has no `end_session_endpoint`: Cognito's
	// `https://<domain>.auth.<region>.amazoncognito.com/logout`. Unset, signing out ends only the app's session.
	OIDC_LOGOUT_URL: z.url({ protocol: /^https$/ }).optional(),
	S3_BUCKET: z.string().min(3),
	// Only for an S3-compatible server (RustFS locally); unset, the SDK talks to AWS itself.
	S3_ENDPOINT: z.url({ protocol: /^https?$/ }).optional(),
	AWS_REGION: z.string().min(1).default('us-east-1'),
	// Read by the AWS SDK itself; listed here only so production can refuse the local placeholder.
	AWS_SECRET_ACCESS_KEY: z.string().min(1).optional(),
	// Draws each day's salt for the owner's hash in the product events.
	EVENTS_SALT_SECRET: z.string().min(32),
	// Set when CloudFront stands in front of the API and sends it as a custom origin header: requests
	// that carry it are counted by the viewer's address. Unset, by the connection's, which behind
	// CloudFront is the edge's: production refuses to start without it.
	ORIGIN_SECRET: z.string().min(32).optional(),
	// The assistant's model on the Claude API. Unset, the API runs and the assistant says it is off.
	ANTHROPIC_API_KEY: z.string().min(1).optional(),
	ASSISTANT_MODEL: z.string().min(1).default('claude-opus-5-5'),
});

type RawConfig = z.infer<typeof rawConfigSchema>;

const configSchema = rawConfigSchema.superRefine(checkProductionValues).transform(toConfig);

/**
 * Reads the configuration from the environment and fails fast when it is invalid.
 */
export function loadConfig(env: NodeJS.ProcessEnv): Config {
	const result = configSchema.safeParse(env);

	if (!result.success) {
		throw new Error(`Invalid environment:\n${z.prettifyError(result.error)}`);
	}

	return result.data;
}

// Production refuses placeholders and plain HTTP: a copied .env.example must never go live.
function checkProductionValues(env: RawConfig, context: z.RefinementCtx): void {
	if (env.NODE_ENV !== NODE_ENV.production) {
		return;
	}

	const secrets = {
		DATABASE_URL: env.DATABASE_URL,
		OIDC_CLIENT_SECRET: env.OIDC_CLIENT_SECRET,
		AWS_SECRET_ACCESS_KEY: env.AWS_SECRET_ACCESS_KEY ?? '',
		ANTHROPIC_API_KEY: env.ANTHROPIC_API_KEY ?? '',
		ORIGIN_SECRET: env.ORIGIN_SECRET ?? '',
		EVENTS_SALT_SECRET: env.EVENTS_SALT_SECRET,
	};
	const origins = { APP_ORIGIN: env.APP_ORIGIN, OIDC_ISSUER_URL: env.OIDC_ISSUER_URL };

	for (const [name, value] of Object.entries(secrets)) {
		if (value.includes(PLACEHOLDER_MARKER)) {
			context.addIssue({ code: 'custom', path: [name], message: `${name} still has a placeholder value` });
		}
	}

	if (env.ORIGIN_SECRET === undefined) {
		context.addIssue({ code: 'custom', path: ['ORIGIN_SECRET'], message: 'ORIGIN_SECRET is required in production' });
	}

	for (const [name, value] of Object.entries(origins)) {
		if (!value.startsWith('https://')) {
			context.addIssue({ code: 'custom', path: [name], message: `${name} must use https in production` });
		}
	}
}

function toConfig(env: RawConfig) {
	const appOrigin = new URL(env.APP_ORIGIN).origin;
	const oidc = {
		issuerUrl: new URL(env.OIDC_ISSUER_URL),
		clientId: env.OIDC_CLIENT_ID,
		clientSecret: env.OIDC_CLIENT_SECRET,
		redirectUri: new URL(API_PATHS.signInCallback, appOrigin),
		logoutUrl: env.OIDC_LOGOUT_URL === undefined ? null : new URL(env.OIDC_LOGOUT_URL),
		postLogoutUri: new URL(WEB_ROUTES.signIn, appOrigin),
	};
	const storage = { bucket: env.S3_BUCKET, endpoint: env.S3_ENDPOINT === undefined ? null : new URL(env.S3_ENDPOINT), region: env.AWS_REGION };

	return {
		nodeEnv: env.NODE_ENV,
		host: env.HOST,
		port: env.PORT,
		logLevel: env.LOG_LEVEL,
		version: env.APP_VERSION,
		databaseUrl: env.DATABASE_URL,
		appOrigin,
		oidc,
		storage,
		assistant: { apiKey: env.ANTHROPIC_API_KEY ?? null, model: env.ASSISTANT_MODEL },
		originSecret: env.ORIGIN_SECRET ?? null,
		eventsSaltSecret: env.EVENTS_SALT_SECRET,
	};
}
