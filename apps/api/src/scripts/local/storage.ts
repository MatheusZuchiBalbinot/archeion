import { setTimeout } from 'node:timers/promises';
import { z } from 'zod';

import { prepareBucket } from '../../infrastructure/storage/prepareBucket';
import { createS3Client } from '../../infrastructure/storage/s3FileStorage';

// Production's bucket comes from Terraform: locally an endpoint is required.
const localStorageEnvSchema = z.object({
	S3_BUCKET: z.string().min(3),
	S3_ENDPOINT: z.url(),
	AWS_REGION: z.string().min(1).default('us-east-1'),
	APP_ORIGIN: z.url(),
});

// RustFS answers a few seconds after its container starts.
const STORAGE_TRIES = 30;
const TRY_DELAY_MS = 1000;

/** The bucket as production has it (prepareBucket), once the local storage answers. */
export async function prepareLocalStorage(processEnv: NodeJS.ProcessEnv): Promise<void> {
	const env = localStorageEnvSchema.parse(processEnv);
	const client = createS3Client({ bucket: env.S3_BUCKET, endpoint: new URL(env.S3_ENDPOINT), region: env.AWS_REGION });
	const setup = { bucket: env.S3_BUCKET, allowedOrigin: new URL(env.APP_ORIGIN).origin };

	await retried(() => prepareBucket(client, setup));
	process.stdout.write(`Bucket ${env.S3_BUCKET} is ready\n`);
}

async function retried(step: () => Promise<void>): Promise<void> {
	for (let attempt = 1; attempt < STORAGE_TRIES; attempt++) {
		try {
			return await step();
		} catch {
			await setTimeout(TRY_DELAY_MS);
		}
	}

	await step();
}
