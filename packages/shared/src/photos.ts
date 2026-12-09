import { z } from 'zod';

import { downloadLinkSchema } from './uploads';
import { locatedNodeSchema } from './views';

export type PhotoDto = z.infer<typeof photoSchema>;

export type PhotoPage = z.infer<typeof photoPageSchema>;

// `takenAt` is the camera's clock written as UTC (EXIF keeps no zone): read its UTC day and time, never convert it.
const photoSchema = z.object({
	item: locatedNodeSchema,
	takenAt: z.iso.datetime().nullable(),
	image: downloadLinkSchema.nullable(),
});

// Newest first by the date taken (or, without one, the date it was uploaded), a page at a time.
export const photoPageSchema = z.object({ items: z.array(photoSchema), nextCursor: z.string().nullable() });
