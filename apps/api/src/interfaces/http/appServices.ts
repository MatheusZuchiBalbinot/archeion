import type { AuthenticateSession } from '../../application/auth/authenticateSession';
import type { CompleteSignIn } from '../../application/auth/completeSignIn';
import type { IdentityProvider } from '../../application/auth/identityProvider';
import type { SignOut, SignOutEverywhere } from '../../application/auth/signOut';
import type { CompleteUpload } from '../../application/files/completeUpload';
import type { GetDownloadUrl } from '../../application/files/getDownloadUrl';
import type { StartUpload } from '../../application/files/startUpload';
import type { CreateFolder } from '../../application/folders/createFolder';
import type { GetFolderPath } from '../../application/folders/getFolderPath';
import type { ListFolderChildren } from '../../application/folders/listFolderChildren';
import type { UpdateNode } from '../../application/nodes/updateNode';
import type { EmptyTrash } from '../../application/trash/emptyTrash';
import type { ListTrash } from '../../application/trash/listTrash';
import type { MoveToTrash } from '../../application/trash/moveToTrash';
import type { RestoreFromTrash } from '../../application/trash/restoreFromTrash';

// What the HTTP layer needs from the rest of the app: use cases and the identity provider.
export type AppServices = {
	readonly checkDatabase: () => Promise<boolean>;
	readonly identityProvider: IdentityProvider;
	readonly completeSignIn: CompleteSignIn;
	readonly authenticateSession: AuthenticateSession;
	readonly signOut: SignOut;
	readonly signOutEverywhere: SignOutEverywhere;
	readonly createFolder: CreateFolder;
	readonly listFolderChildren: ListFolderChildren;
	readonly getFolderPath: GetFolderPath;
	readonly updateNode: UpdateNode;
	readonly startUpload: StartUpload;
	readonly completeUpload: CompleteUpload;
	readonly getDownloadUrl: GetDownloadUrl;
	readonly moveToTrash: MoveToTrash;
	readonly listTrash: ListTrash;
	readonly restoreFromTrash: RestoreFromTrash;
	readonly emptyTrash: EmptyTrash;
};
