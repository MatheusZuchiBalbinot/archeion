import type { ReactElement, ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import type { QueryState } from '@/api/queryState';
import ConfirmDialog from '@/components/ui/overlays/confirmDialog/ConfirmDialog';
import Dialog from '@/components/ui/overlays/dialog/Dialog';
import { dateTimeFormat, localeOf } from '@/lib/format/locale';
import dialogsStyles from '@/styles/modules/dialogs.module.css';

import ActiveLinkList from './activeLinkList/ActiveLinkList';
import CreatedLink from './createdLink/CreatedLink';
import LinkForm, { type LinkFormValues, type LinkLimitChoice } from './linkForm/LinkForm';
import { useLinkLifecycle, type LinkLifecycleOptions } from './useLinkLifecycle';

type DialogLink = {
	readonly id: string;
	readonly hasPassword: boolean;
	readonly expiresAt: string;
};

type LinkDialogProps<TLink extends DialogLink, TRequest> = {
	readonly title: string;
	readonly lead: string | null;
	// The item the links lead to, as the created link and the revoke question name it.
	readonly itemName: string;
	readonly links: QueryState<{ readonly items: ReadonlyArray<TLink> }>;
	readonly lifecycle: LinkLifecycleOptions<TLink, TRequest>;
	// Empty when the kind of link has no limit to choose.
	readonly limitLabel: string;
	readonly limits: ReadonlyArray<LinkLimitChoice>;
	readonly requestOf: (values: LinkFormValues) => TRequest;
	readonly emptyText: string;
	readonly usageOf: (link: TLink) => ReactNode;
	readonly revokeTextOf: (expiry: string) => string;
	readonly onClose: () => void;
};

export default function LinkDialog<TLink extends DialogLink, TRequest>({
	title,
	lead,
	itemName,
	links,
	lifecycle,
	limitLabel,
	limits,
	requestOf,
	emptyText,
	usageOf,
	revokeTextOf,
	onClose,
}: LinkDialogProps<TLink, TRequest>): ReactElement {
	const { t, i18n } = useTranslation();
	const actions = useLinkLifecycle(lifecycle);
	const dateFormat = dateTimeFormat(localeOf(i18n), { dateStyle: 'short', timeStyle: 'short' });

	async function create(values: LinkFormValues): Promise<void> {
		await actions.create(requestOf(values));
	}

	function formatExpiry(link: TLink): string {
		return dateFormat.format(new Date(link.expiresAt));
	}

	return (
		<>
			<Dialog title={title} onClose={onClose}>
				{lead !== null && <p className={dialogsStyles.dialogLead}>{lead}</p>}
				<LinkForm limitLabel={limitLabel} limits={limits} onCreate={create} />
				{actions.createdUrl !== null && <CreatedLink url={actions.createdUrl} name={itemName} />}
				<ActiveLinkList
					state={links}
					emptyText={emptyText}
					expiryOf={formatExpiry}
					usageOf={usageOf}
					onRevoke={actions.askToRevoke}
				/>
				<div className="dialog-actions">
					<button type="button" className="button button-secondary" onClick={onClose}>
						{t('shares.dialog.close')}
					</button>
				</div>
			</Dialog>
			{actions.revoking !== null && (
				<ConfirmDialog
					title={t('shares.revokeConfirm.title')}
					confirmLabel={t('shares.revokeConfirm.confirm')}
					onConfirm={actions.revoke}
					onClose={() => actions.askToRevoke(null)}
				>
					<p>{revokeTextOf(formatExpiry(actions.revoking))}</p>
				</ConfirmDialog>
			)}
		</>
	);
}
