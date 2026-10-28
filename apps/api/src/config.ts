import { z } from 'zod';

export type Config = z.output<typeof configSchema>;

export type LogLevel = Config['logLevel'];

const DEFAULT_PORT = 3000;
const MAX_PORT = 65_535;

const configSchema = z
	.object({
		NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
		// Loopback by default; the container image sets 0.0.0.0.
		HOST: z.string().min(1).default('127.0.0.1'),
		PORT: z.coerce.number().int().min(1).max(MAX_PORT).default(DEFAULT_PORT),
		LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
		APP_VERSION: z.string().min(1).default('dev'),
	})
	.transform((env) => ({ nodeEnv: env.NODE_ENV, host: env.HOST, port: env.PORT, logLevel: env.LOG_LEVEL, version: env.APP_VERSION }));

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
