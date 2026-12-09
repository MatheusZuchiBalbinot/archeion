import type { NodeId } from '@archeion/shared';

// The whole drive without one.
export type ActivityScope = { readonly folderId: NodeId } | { readonly nodeId: NodeId };
