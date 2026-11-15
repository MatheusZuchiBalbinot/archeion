// The worker says it is alive on a timer; the health reads how long ago it last did.
export interface WorkerHeartbeats {
	record(): Promise<void>;
	// Null when no worker ever said it.
	lastBeatAt(): Promise<Date | null>;
}
