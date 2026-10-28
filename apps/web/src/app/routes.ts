import { WEB_ROUTES } from '@archeion/shared';

// Route patterns of the router. The API redirects to `home` and `signIn`, so those two come from
// the shared package; build links to a folder with `folderRoute`.
export const ROUTES = {
	home: WEB_ROUTES.home,
	signIn: WEB_ROUTES.signIn,
	folder: '/folders/:folderId',
	trash: '/trash',
} as const;

export function folderRoute(folderId: string): string {
	return `/folders/${encodeURIComponent(folderId)}`;
}
