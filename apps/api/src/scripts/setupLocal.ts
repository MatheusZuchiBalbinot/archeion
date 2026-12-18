import { loadConfig } from '../config';
import { NODE_ENV } from '../constants/archeion';
import { ensureLocalAccounts } from './local/accounts';
import { writeSampleDrives } from './local/sampleDrives';
import { prepareLocalStorage } from './local/storage';

/** The bucket, the local accounts and, with `--sample-drives`, the sample drives. Safe to run again. */
async function setupLocal(withSampleDrives: boolean): Promise<void> {
	const config = loadConfig(process.env);

	if (config.nodeEnv === NODE_ENV.production) {
		throw new Error('The local setup never runs in production');
	}

	await prepareLocalStorage(process.env);
	await ensureLocalAccounts(config);

	if (withSampleDrives) {
		await writeSampleDrives(config);
	}
}

try {
	await setupLocal(process.argv.includes('--sample-drives'));
} catch (error) {
	process.stderr.write(
		`The local setup failed: ${error instanceof Error ? (error.stack ?? error.message) : String(error)}\n`,
	);
	process.exitCode = 1;
}
