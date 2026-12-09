// The migrated database the global setup prepares and every test file clones.
export const TEMPLATE_DATABASE = 'archeion_template';

// The app's origin in the tests: the API checks it on every state-changing request, and the
// storage bucket allows POSTs from it.
export const TEST_ORIGIN = 'http://app.test';

// One bucket for the whole run: object keys are UUIDs, so test files never collide.
export const TEST_BUCKET = 'archeion-test';

// Credentials of the throwaway storage container, not a secret.
export const TEST_STORAGE_CREDENTIALS = {
	accessKeyId: 'archeion-test',
	secretAccessKey: 'archeion-test-secret',
} as const;
