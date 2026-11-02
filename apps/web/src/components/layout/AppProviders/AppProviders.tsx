import type { ReactElement, ReactNode } from 'react';

import ItemDragProvider from '@/components/drag/ItemDragProvider/ItemDragProvider';
import ShortcutsProvider from '@/components/shortcuts/ShortcutsProvider/ShortcutsProvider';
import SpotlightProvider from '@/components/spotlight/SpotlightProvider/SpotlightProvider';
import UploadsProvider from '@/components/uploads/UploadsProvider/UploadsProvider';
import ViewModeProvider from '@/components/viewMode/ViewModeProvider/ViewModeProvider';

type AppProvidersProps = {
	// Whose session the uploads belong to: signing out, or in as someone else, ends them.
	readonly sessionKey: string | null;
	readonly children: ReactNode;
};

/**
 * What every page of the app can reach: the spotlight, the queue of uploads, the view mode, the
 * shortcuts and the item being dragged. Always mounted, so nothing is rebuilt when the session
 * resolves; the spotlight sits outside the uploads, which point out each file they finish.
 */
export default function AppProviders({ sessionKey, children }: AppProvidersProps): ReactElement {
	return (
		<SpotlightProvider>
			<UploadsProvider sessionKey={sessionKey}>
				<ViewModeProvider>
					<ShortcutsProvider>
						<ItemDragProvider>{children}</ItemDragProvider>
					</ShortcutsProvider>
				</ViewModeProvider>
			</UploadsProvider>
		</SpotlightProvider>
	);
}
