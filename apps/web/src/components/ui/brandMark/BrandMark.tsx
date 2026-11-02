import type { ReactElement } from 'react';

import brandMarkUrl from '@/assets/brand-mark.svg';
import { cx } from '@/lib/cx';

type BrandMarkProps = {
	readonly className?: string;
};

// Its size, so the space is kept before the image loads and nothing shifts when it does.
const MARK_SIZE = 32;

/**
 * Archeion's mark, the same file as the favicon. Always beside the name or a heading that says
 * "Archeion", so it is decorative here.
 */
export default function BrandMark({ className }: BrandMarkProps): ReactElement {
	return <img className={cx('brand-mark', className)} src={brandMarkUrl} alt="" width={MARK_SIZE} height={MARK_SIZE} />;
}
