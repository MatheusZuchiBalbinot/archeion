import type { AuthenticateSession } from '../../application/auth/authenticateSession';
import type { CompleteSignIn } from '../../application/auth/completeSignIn';
import type { IdentityProvider } from '../../application/auth/identityProvider';
import type { SignOut, SignOutEverywhere } from '../../application/auth/signOut';
import type { CreateFolder } from '../../application/folders/createFolder';
import type { GetFolderPath } from '../../application/folders/getFolderPath';
import type { ListFolderChildren } from '../../application/folders/listFolderChildren';
import type { UpdateFolder } from '../../application/folders/updateFolder';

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
	readonly updateFolder: UpdateFolder;
};
