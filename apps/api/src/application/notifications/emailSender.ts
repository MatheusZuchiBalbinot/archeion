import type { Notification } from './notifications';

// What the daily email tells an owner: the notices as the panel and the assistant see them, split
// into what happened since the last digest and what asks for something soon.
export type ActivityDigest = {
	readonly to: string;
	readonly since: Date;
	readonly happened: ReadonlyArray<Notification>;
	readonly upcoming: ReadonlyArray<Notification>;
};

/**
 * The emails the app sends, one method per kind: the adapter owns the wording and the language, as
 * a provider's template does.
 */
export interface EmailSender {
	sendActivityDigest(digest: ActivityDigest): Promise<void>;
}
