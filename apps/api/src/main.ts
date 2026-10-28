import type { FastifyInstance } from 'fastify';

import { buildApp } from './interfaces/http/app';
import { loadConfig } from './config';

const SHUTDOWN_SIGNALS = ['SIGINT', 'SIGTERM'] as const;
// In-flight requests get this long to finish before the process gives up on them.
const SHUTDOWN_TIMEOUT_MS = 10_000;

try {
	await start();
} catch (error) {
	process.stderr.write(`Failed to start: ${String(error)}\n`);
	process.exitCode = 1;
}

async function start(): Promise<void> {
	const config = loadConfig(process.env);
	const app = await buildApp({ config });

	for (const signal of SHUTDOWN_SIGNALS) {
		process.once(signal, () => void shutDown(app, signal));
	}

	await app.listen({ host: config.host, port: config.port });
}

async function shutDown(app: FastifyInstance, signal: NodeJS.Signals): Promise<void> {
	app.log.info({ signal }, 'shutting down');

	const forceExitTimer = setTimeout(forceExit, SHUTDOWN_TIMEOUT_MS);

	forceExitTimer.unref();
	await app.close();

	function forceExit(): void {
		app.log.error('shutdown timed out, exiting');
		process.exit(1);
	}
}
