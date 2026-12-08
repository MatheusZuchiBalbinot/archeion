import { pino } from 'pino';

import { buildWorkerTasks } from './composition/workerTasks';
import { NOTIFY_CHANNEL, SHUTDOWN_SIGNALS, SHUTDOWN_TIMEOUT_MS } from './constants/archeion';
import { listenToChannel } from './infrastructure/database/channelListener';
import { createPool } from './infrastructure/database/database';
import { workQueueOf } from './infrastructure/database/notifications';
import { createAccountMailer } from './infrastructure/email/accountMailerFromConfig';
import { createLogProductEvents } from './infrastructure/observability/logProductEvents';
import { createS3DownloadUrlSigner } from './infrastructure/storage/s3DownloadUrlSigner';
import { createS3Client, createS3FileStorage } from './infrastructure/storage/s3FileStorage';
import { LOG_SERIALIZERS } from './lib/logSerializers';
import { startBackgroundTasks } from './backgroundTasks';
import { loadWorkerConfig } from './config';

// A database restart drops the listener; until it is back, the rounds' own looks keep the queues going.
const RELISTEN_DELAY_MS = 5000;

try {
	start();
} catch (error) {
	process.stderr.write(`Failed to start the worker: ${String(error)}\n`);
	process.exitCode = 1;
}

/**
 * The background work, in its own process: the API only serves requests, and one worker runs the
 * tasks however many API processes there are.
 */
function start(): void {
	const config = loadWorkerConfig(process.env);
	const log = pino({ level: config.logLevel, serializers: LOG_SERIALIZERS });
	const pool = createPool(config.databaseUrl);
	const storageClient = createS3Client(config.storage);
	const storage = createS3FileStorage(storageClient, config.storage.bucket);
	// Reads files straight from storage: never through the signer of public downloads.
	const contentSigner = createS3DownloadUrlSigner(storageClient, config.storage.bucket);
	const mailer = createAccountMailer({ ...config.email, appOrigin: config.appOrigin }, log);
	const productEvents = createLogProductEvents({ logger: log, saltSecret: config.eventsSaltSecret });
	const tasks = buildWorkerTasks({ pool, storage, contentSigner, failureLog: log, mailer, productEvents });
	const background = startBackgroundTasks(tasks, log);
	const workListener = listenToChannel({
		pool,
		channel: NOTIFY_CHANNEL.work,
		onNotification: wakeFor,
		failureLog: log,
		relistenDelayMs: RELISTEN_DELAY_MS,
	});

	for (const signal of SHUTDOWN_SIGNALS) {
		process.once(signal, () => void shutDown(signal));
	}

	async function shutDown(signal: NodeJS.Signals): Promise<void> {
		log.info({ signal }, 'shutting down');

		const forceExitTimer = setTimeout(forceExit, SHUTDOWN_TIMEOUT_MS);

		forceExitTimer.unref();
		// The round or purge already running finishes first, then the emails it left going out, then the
		// connections.
		workListener.close();
		await background.stop();
		await mailer.close();
		await pool.end();
	}

	function wakeFor(payload: string): void {
		const queue = workQueueOf(payload);

		if (queue !== null) {
			background.wake(queue);
		}
	}

	function forceExit(): void {
		log.error('shutdown timed out, exiting');
		process.exit(1);
	}
}
