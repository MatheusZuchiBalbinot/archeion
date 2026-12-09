import type { NodeId, UserId } from '@archeion/shared';

export type OwnedFolder = { readonly ownerId: UserId; readonly folderId: NodeId };

export type OwnedFile = { readonly ownerId: UserId; readonly fileId: NodeId };

export type OwnedNode = { readonly ownerId: UserId; readonly nodeId: NodeId };
