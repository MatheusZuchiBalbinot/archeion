import { describe, expect, it } from 'vitest';

import { loadConfig } from './config';

describe('loadConfig', () => {
	it('applies the defaults when the environment is empty', () => {
		const config = loadConfig({});

		expect(config).toEqual({ nodeEnv: 'development', host: '127.0.0.1', port: 3000, logLevel: 'info', version: 'dev' });
	});

	it('reads every variable from the environment', () => {
		const env = { NODE_ENV: 'production', HOST: '0.0.0.0', PORT: '8080', LOG_LEVEL: 'warn', APP_VERSION: 'abc123' };
		const config = loadConfig(env);

		expect(config).toEqual({ nodeEnv: 'production', host: '0.0.0.0', port: 8080, logLevel: 'warn', version: 'abc123' });
	});

	it.each(['0', '65536', 'abc', '80.5'])('rejects the port %s', (port) => {
		expect(() => loadConfig({ PORT: port })).toThrow(/PORT/);
	});

	it('rejects an unknown log level', () => {
		expect(() => loadConfig({ LOG_LEVEL: 'verbose' })).toThrow(/LOG_LEVEL/);
	});
});
