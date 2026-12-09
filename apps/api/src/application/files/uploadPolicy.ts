// Time to start sending the file once the ticket is issued.
export const UPLOAD_TICKET_TTL_SECONDS = 10 * 60;

// A transfer started just before the ticket expired may still be running.
export const STALE_UPLOAD_GRACE_SECONDS = 60 * 60;
