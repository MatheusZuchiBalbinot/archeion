// PLAN.md, seção 2: time to start sending the file once the ticket is issued.
export const UPLOAD_TICKET_TTL_SECONDS = 10 * 60;

// A transfer that started just before the ticket expired may still be running. A pending upload
// is only taken as abandoned, and its slot and bytes freed, this long after the expiry.
export const STALE_UPLOAD_GRACE_SECONDS = 60 * 60;
