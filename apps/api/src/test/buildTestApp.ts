import { Writable } from 'node:stream';
import type { FastifyInstance } from 'fastify';

import { loadConfig } from '../config';
import { buildApp } from '../interfaces/http/app';

export type TestApp = {
	readonly app: FastifyInstance;
	// The JSON log lines the app wrote so far, parsed.
	readonly readLogs: () => ReadonlyArray<Record<string, unknown>>;
};

export const TEST_VERSION = 'test-version';

/**
 * The real app, with a fixed version and its logs captured in memory.
 */
export async function buildTestApp(): Promise<TestApp> {
	const logLines: string[] = [];
	const logStream = new Writable({ write: captureLogLine });
	const config = loadConfig({ NODE_ENV: 'test', APP_VERSION: TEST_VERSION });
	const app = await buildApp({ config, logStream });

	function captureLogLine(chunk: Buffer, _encoding: BufferEncoding, callback: () => void): void {
		logLines.push(chunk.toString());
		callback();
	}

	function readLogs(): ReadonlyArray<Record<string, unknown>> {
		return logLines.map(parseLogLine);
	}

	return { app, readLogs };
}

function parseLogLine(line: string): Record<string, unknown> {
	const parsed: unknown = JSON.parse(line);

	if (typeof parsed !== 'object' || parsed === null) {
		throw new Error(`Log line is not a JSON object: ${line}`);
	}

	return Object.fromEntries(Object.entries(parsed));
}
