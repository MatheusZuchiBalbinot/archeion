import {
	CreateBucketCommand,
	PutBucketCorsCommand,
	PutBucketLifecycleConfigurationCommand,
	S3ServiceException,
	type S3Client,
} from '@aws-sdk/client-s3';

export type BucketSetup = {
	readonly bucket: string;
	// The only origin whose pages may post files to the bucket.
	readonly allowedOrigin: string;
};

const CORS_MAX_AGE_SECONDS = 3000;
const PENDING_EXPIRY_DAYS = 1;
const ALREADY_EXISTS_ERRORS: ReadonlySet<string> = new Set(['BucketAlreadyOwnedByYou', 'BucketAlreadyExists']);

/**
 * Creates the files bucket as production has it (PLAN.md, Fase 7): private, POST (uploads) and GET
 * (the preview reading a file through its signed link) from the app's origin only, and pending
 * uploads deleted after a day. For local storage and the tests; in
 * production Terraform owns the bucket. Safe to run again.
 */
export async function prepareBucket(client: S3Client, setup: BucketSetup): Promise<void> {
	await createBucketIfMissing(client, setup.bucket);

	const corsRule = {
		AllowedMethods: ['POST', 'GET'],
		AllowedOrigins: [setup.allowedOrigin],
		AllowedHeaders: ['*'],
		MaxAgeSeconds: CORS_MAX_AGE_SECONDS,
	};
	const pendingRule = {
		ID: 'expire-pending-uploads',
		Status: 'Enabled' as const,
		Filter: { Prefix: 'pending/' },
		Expiration: { Days: PENDING_EXPIRY_DAYS },
	};

	await client.send(new PutBucketCorsCommand({ Bucket: setup.bucket, CORSConfiguration: { CORSRules: [corsRule] } }));
	await client.send(new PutBucketLifecycleConfigurationCommand({ Bucket: setup.bucket, LifecycleConfiguration: { Rules: [pendingRule] } }));
}

async function createBucketIfMissing(client: S3Client, bucket: string): Promise<void> {
	try {
		await client.send(new CreateBucketCommand({ Bucket: bucket }));
	} catch (error) {
		const isAlreadyThere = error instanceof S3ServiceException && ALREADY_EXISTS_ERRORS.has(error.name);

		if (!isAlreadyThere) {
			throw error;
		}
	}
}
