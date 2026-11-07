import { LockKeyhole } from 'lucide-react';
import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import StatusIntro from '@/components/ui/feedback/statusIntro/StatusIntro';
import { STATUS } from '@/constants/archeion';

import LinkPasswordForm from './linkPasswordForm/LinkPasswordForm';
import type { LinkUnlock } from './useLinkUnlock';

type LockedLinkProps = {
	readonly eyebrow: string;
	readonly heading: string;
	readonly lead: string;
	readonly unlock: LinkUnlock<unknown>;
};

/**
 * A public link behind a password, before the right one: what kind of link it is, and nothing of
 * what it holds.
 */
export default function LockedLink({ eyebrow, heading, lead, unlock }: LockedLinkProps): ReactElement {
	const { t } = useTranslation();
	const { state } = unlock;
	const isUnlocking = state.status === STATUS.locked && state.isUnlocking;
	const error = state.status === STATUS.locked ? state.error : null;

	return (
		<div className="center-page">
			<StatusIntro
				tone="info"
				icon={LockKeyhole}
				eyebrow={eyebrow}
				title={heading}
				description={lead}
				footer={<LinkPasswordForm submitLabel={t('shares.public.unlock')} error={error} isBusy={isUnlocking} onSubmit={unlock.submit} />}
			/>
		</div>
	);
}
