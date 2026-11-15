import { describeDownloadUrlSignerContract } from '../../test/downloadUrlSignerContract';
import { createTestStorage } from '../../test/testStorage';

describeDownloadUrlSignerContract('the S3 presigned signer', createTestStorage);
