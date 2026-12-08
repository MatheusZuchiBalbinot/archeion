import { z } from 'zod';

export type AccountLinkId = z.infer<typeof accountLinkIdSchema>;

// An emailed link of the account, never shown: the email carries its token, not its id.
export const accountLinkIdSchema = z.uuid().brand<'AccountLinkId'>();
