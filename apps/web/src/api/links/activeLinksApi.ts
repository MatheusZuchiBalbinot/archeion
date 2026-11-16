import { activeLinksSchema, API_PATHS, type ActiveLinks } from '@archeion/shared';

import { apiQuery, type ApiQuery } from '@/api/apiQuery';
import { getJson, type ApiResult } from '@/api/client';
import { QUERY_KEYS } from '@/api/queryKeys';
import { PUBLIC_LINK_KIND, type PublicLinkRef } from '@/constants/archeion';
import { assertUnreachable } from '@/lib/assertUnreachable';

import { revokeAlbumLink } from './albumsApi';
import { revokeFolderLink } from './folderLinksApi';
import { revokeShareLink } from './sharesApi';
import { revokeUploadLink } from './uploadLinksApi';

export const activeLinksQuery: ApiQuery<ActiveLinks> = apiQuery(QUERY_KEYS.activeLinks, listActiveLinks);

// Each kind keeps its own revoking route; the shared page revokes any of them.
export function revokePublicLink(link: PublicLinkRef): Promise<ApiResult<null>> {
	switch (link.kind) {
		case PUBLIC_LINK_KIND.share:
			return revokeShareLink(link.id);
		case PUBLIC_LINK_KIND.uploadLink:
			return revokeUploadLink(link.id);
		case PUBLIC_LINK_KIND.album:
			return revokeAlbumLink(link.id);
		case PUBLIC_LINK_KIND.folderLink:
			return revokeFolderLink(link.id);
		default:
			return assertUnreachable(link);
	}
}

function listActiveLinks(): Promise<ApiResult<ActiveLinks>> {
	return getJson(API_PATHS.activeLinks, activeLinksSchema);
}
