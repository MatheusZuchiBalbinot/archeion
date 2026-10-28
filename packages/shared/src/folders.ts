import { z } from 'zod';

import { nodeIdSchema } from './ids';
import { nodeNameSchema } from './nodeName';

export type FolderDto = z.infer<typeof folderSchema>;

export type FolderPage = z.infer<typeof folderPageSchema>;

export type FolderPath = z.infer<typeof folderPathSchema>;

// What a client sends, before the API normalizes the name.
export type CreateFolderRequest = z.input<typeof createFolderRequestSchema>;

export type UpdateNodeRequest = z.input<typeof updateNodeRequestSchema>;

// The root folder has no parent and an empty name: clients show it under their own label.
export const folderSchema = z.object({
	id: nodeIdSchema,
	parentId: nodeIdSchema.nullable(),
	name: z.string(),
	createdAt: z.iso.datetime(),
	updatedAt: z.iso.datetime(),
});

export const folderPageSchema = z.object({ items: z.array(folderSchema), nextCursor: z.string().nullable() });

// From the root down to the folder itself.
export const folderPathSchema = z.object({ items: z.array(folderSchema) });

export const folderParamsSchema = z.object({ folderId: nodeIdSchema });

export const nodeParamsSchema = z.object({ nodeId: nodeIdSchema });

export const createFolderRequestSchema = z.object({ parentId: nodeIdSchema, name: nodeNameSchema });

export const updateNodeRequestSchema = z
	.object({ name: nodeNameSchema.optional(), parentId: nodeIdSchema.optional() })
	.refine(hasSomeChange, { message: 'Send a new name, a new parent or both' });

function hasSomeChange(request: { name?: string; parentId?: string }): boolean {
	return request.name !== undefined || request.parentId !== undefined;
}
