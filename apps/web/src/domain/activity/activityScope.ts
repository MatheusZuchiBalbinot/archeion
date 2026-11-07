import type { NodeId } from '@archeion/shared';

// What the activity is about: a folder with everything under it, or one item; the whole drive without one.
export type ActivityScope = { readonly folderId: NodeId } | { readonly nodeId: NodeId };
