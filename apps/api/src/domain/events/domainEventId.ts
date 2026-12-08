import { z } from 'zod';

export type DomainEventId = z.infer<typeof domainEventIdSchema>;

export const domainEventIdSchema = z.uuid().brand<'DomainEventId'>();
