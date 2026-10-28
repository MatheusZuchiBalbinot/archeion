import { z } from 'zod';

import { prepareBucket } from './prepareBucket';
import { createS3Client } from './s3FileStorage';

// `pnpm storage:setup`: creates the local bucket in RustFS. Never for production, where the
// bucket comes from Terraform, so an endpoint is required.
const localStorageEnvSchema = z.object({
	S3_BUCKET: z.string().min(3),
	S3_ENDPOINT: z.url(),
	AWS_REGION: z.string().min(1).default('us-east-1'),
	APP_ORIGIN: z.url(),
});

try {
	const env = localStorageEnvSchema.parse(process.env);
	const client = createS3Client({ bucket: env.S3_BUCKET, endpoint: new URL(env.S3_ENDPOINT), region: env.AWS_REGION });

	await prepareBucket(client, { bucket: env.S3_BUCKET, allowedOrigin: new URL(env.APP_ORIGIN).origin });
	process.stdout.write(`Bucket ${env.S3_BUCKET} is ready\n`);
} catch (error) {
	process.stderr.write(`Storage setup failed: ${String(error)}\n`);
	process.exitCode = 1;
}
