import type { ActivityRoutesOptions } from './routes/activityRoutes';
import type { AlbumRoutesOptions } from './routes/albumRoutes';
import type { AssistantRoutesOptions } from './routes/assistantRoutes';
import type { AuthServices } from './routes/authRoutes';
import type { CollectionRoutesOptions } from './routes/collectionRoutes';
import type { CopyRoutesOptions } from './routes/copyRoutes';
import type { CredentialServices } from './routes/credentialRoutes';
import type { DocumentRoutesOptions } from './routes/documentRoutes';
import type { EventRoutesOptions } from './routes/eventRoutes';
import type { FolderLinkRoutesOptions } from './routes/folderLinkRoutes';
import type { FolderRoutesOptions } from './routes/folderRoutes';
import type { HealthServices } from './routes/healthRoutes';
import type { NoteRoutesOptions } from './routes/noteRoutes';
import type { PublicAlbumServices } from './routes/publicAlbumRoutes';
import type { PublicFolderLinkServices } from './routes/publicFolderLinkRoutes';
import type { PublicShareServices } from './routes/publicShareRoutes';
import type { PublicUploadLinkServices } from './routes/publicUploadLinkRoutes';
import type { RewindRoutesOptions } from './routes/rewindRoutes';
import type { RuleRoutesOptions } from './routes/ruleRoutes';
import type { SearchRoutesOptions } from './routes/searchRoutes';
import type { SessionRoutesOptions } from './routes/sessionRoutes';
import type { ShareRoutesOptions } from './routes/shareRoutes';
import type { StarRoutesOptions } from './routes/starRoutes';
import type { TrashRoutesOptions } from './routes/trashRoutes';
import type { UploadLinkRoutesOptions } from './routes/uploadLinkRoutes';
import type { UploadRoutesOptions } from './routes/uploadRoutes';
import type { VersionRoutesOptions } from './routes/versionRoutes';
import type { ViewRoutesOptions } from './routes/viewRoutes';
import type { PasswordTriesServices } from './rateLimits';
import type { SessionScopeServices } from './session';

// What the HTTP layer needs from the rest of the app: exactly what its routes and the session scope
// declare, so a use case is named once, where it is served.
export type AppServices = HealthServices &
	PasswordTriesServices &
	AuthServices &
	CredentialServices &
	SessionScopeServices &
	PublicShareServices &
	PublicUploadLinkServices &
	PublicAlbumServices &
	PublicFolderLinkServices &
	SessionRoutesOptions &
	FolderRoutesOptions &
	UploadRoutesOptions &
	CopyRoutesOptions &
	TrashRoutesOptions &
	ShareRoutesOptions &
	ViewRoutesOptions &
	StarRoutesOptions &
	SearchRoutesOptions &
	ActivityRoutesOptions &
	CollectionRoutesOptions &
	NoteRoutesOptions &
	AlbumRoutesOptions &
	DocumentRoutesOptions &
	EventRoutesOptions &
	RewindRoutesOptions &
	VersionRoutesOptions &
	AssistantRoutesOptions &
	UploadLinkRoutesOptions &
	FolderLinkRoutesOptions &
	RuleRoutesOptions;
