import { z } from 'zod';

import { fileSchema, folderSchema } from './folders';
import { literalsOf } from './literals';

export type CopyJobId = z.infer<typeof copyJobIdSchema>;

export type CopyJob = z.infer<typeof copyJobSchema>;

export type NodeCopy = z.infer<typeof nodeCopySchema>;

// A folder's copy runs in the background: its files are copied one by one in storage. As a tuple
// too: the database's check is built from it.
export const COPY_JOB_STATUSES = ['copying', 'done'] as const;

export const COPY_JOB_STATUS = literalsOf(COPY_JOB_STATUSES);

export const copyJobIdSchema = z.uuid().brand<'CopyJobId'>();

export const copyJobParamsSchema = z.object({ jobId: copyJobIdSchema });

// How far a folder's copy got: the files copied so far, and those whose original was gone by then.
export const copyJobSchema = z.object({
	id: copyJobIdSchema,
	status: z.enum(COPY_JOB_STATUSES),
	totalFiles: z.number().int().nonnegative(),
	copiedFiles: z.number().int().nonnegative(),
	failedFiles: z.number().int().nonnegative(),
});

// A file's copy is ready at once; a folder's is there at once with its subfolders, and its files
// arrive as the job copies them.
export const nodeCopySchema = z.discriminatedUnion('kind', [
	z.object({ kind: z.literal('file'), file: fileSchema }),
	z.object({ kind: z.literal('folder'), folder: folderSchema, job: copyJobSchema }),
]);
