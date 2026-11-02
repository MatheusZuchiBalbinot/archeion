import type { ReactElement } from 'react';

import type { CategoryShare } from '../domain/storageShares/storageShares';
import styles from './UsageDonut.module.css';

type UsageDonutProps = {
	readonly shares: ReadonlyArray<CategoryShare>;
	readonly totalBytes: number;
};

type Segment = {
	readonly category: CategoryShare['category'];
	readonly start: number;
	readonly length: number;
};

const CENTER = 21;
// A circle whose circumference is 100: each kind's arc is as long as its percent of the space used.
const RADIUS = 15.915_494;
const STROKE_WIDTH = 4;
const FULL_CIRCLE = 100;
// The arcs begin at twelve o'clock, a quarter of the way round from where SVG starts them.
const TOP_OFFSET = 25;
// A sliver of track between two kinds, left out of arcs too short to spare it.
const GAP = 0.8;

/**
 * Drawing only: the legend beside it says the same in words.
 */
export default function UsageDonut({ shares, totalBytes }: UsageDonutProps): ReactElement {
	const segments = segmentsOf(shares, totalBytes);

	return (
		<svg className={styles.usageDonut} viewBox="0 0 42 42" aria-hidden="true">
			<circle className={styles.usageDonutTrack} cx={CENTER} cy={CENTER} r={RADIUS} strokeWidth={STROKE_WIDTH} />
			{segments.map((segment) => (
				<circle
					key={segment.category}
					className={styles.usageDonutArc}
					data-category={segment.category}
					cx={CENTER}
					cy={CENTER}
					r={RADIUS}
					strokeWidth={STROKE_WIDTH}
					strokeDasharray={`${String(segment.length)} ${String(FULL_CIRCLE - segment.length)}`}
					strokeDashoffset={TOP_OFFSET - segment.start}
				/>
			))}
		</svg>
	);
}

function segmentsOf(shares: ReadonlyArray<CategoryShare>, totalBytes: number): ReadonlyArray<Segment> {
	if (totalBytes === 0) {
		return [];
	}

	const percents = shares.map((share) => (share.bytes / totalBytes) * FULL_CIRCLE);
	const hasSeveral = shares.length > 1;

	return shares.map((share, index) => {
		const start = percents.slice(0, index).reduce((total, percent) => total + percent, 0);
		const percent = percents[index] ?? 0;
		const length = hasSeveral && percent > GAP ? percent - GAP : percent;

		return { category: share.category, start, length };
	});
}
