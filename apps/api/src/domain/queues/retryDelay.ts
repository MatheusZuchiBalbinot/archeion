import { QUEUE_RETRY } from '../../constants/archeion';

export function retryDelaySeconds(attempts: number): number {
	const doublings = Math.max(attempts - 1, 0);

	return Math.min(QUEUE_RETRY.baseDelaySeconds * 2 ** doublings, QUEUE_RETRY.maxDelaySeconds);
}
