import { loadConfig } from '../config';
import { NODE_ENV } from '../constants/archeion';
import { ensureLocalAccounts } from './local/accounts';
import { writeSampleDrives } from './local/sampleDrives';
import { prepareLocalStorage } from './local/storage';

/**
 * What the local stack needs after the migrations: the bucket, the local accounts and, with `--sample-drives`, the
 * sample drives of Ana and Bruno. Everything can run again. `pnpm dev` and the containers of deploy/demo run it at
 * every start; the browser tests, without the sample drives. Refused in production, where accounts open only through
 * the link sent to their address and the bucket comes from Terraform.
 */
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
