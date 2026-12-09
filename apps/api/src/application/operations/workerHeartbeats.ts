// The health reads how long ago the worker last said it is alive.
export interface WorkerHeartbeats {
	record(): Promise<void>;
	// Null when no worker ever said it.
	lastBeatAt(): Promise<Date | null>;
}
