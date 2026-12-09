import { RotateCcw, ZoomIn, ZoomOut } from 'lucide-react';
import { useState, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { TransformComponent, TransformWrapper } from 'react-zoom-pan-pinch';

import IconButton from '@/components/ui/IconButton';

import styles from './ZoomableImage.module.css';

type ZoomableImageProps = {
	readonly src: string;
	readonly alt: string;
};

const MAX_SCALE = 6;
// Multiplied by each wheel event's distance (about 100 for a mouse notch, a few for a trackpad):
// some 20% a notch, and a trackpad pinch in small, smooth steps.
const WHEEL_STEP = 0.002;
const BUTTON_STEP = 0.5;
// The fit on screen: anything above it is zoomed. Room for rounding while it animates, at either end.
const FIT_SCALE = 1;
const SCALE_ROUNDING = 0.01;
const ZOOMED_ABOVE = FIT_SCALE + SCALE_ROUNDING;
const AT_MOST_FROM = MAX_SCALE - SCALE_ROUNDING;

/**
 * While zoomed, the area says so (`data-zoomed`), so a drag to look around is not taken for a swipe to the next photo.
 */
export default function ZoomableImage({ src, alt }: ZoomableImageProps): ReactElement {
	const { t } = useTranslation();
	const [isZoomed, setIsZoomed] = useState(false);
	const [isAtMost, setIsAtMost] = useState(false);

	// Called on every frame of a zoom: setting the same answers again does not re-render.
	function handleTransform(_ref: unknown, state: { readonly scale: number }): void {
		setIsZoomed(state.scale > ZOOMED_ABOVE);
		setIsAtMost(state.scale >= AT_MOST_FROM);
	}

	return (
		<div className={styles.zoomableImage} data-zoomed={isZoomed ? '' : undefined}>
			<TransformWrapper
				minScale={FIT_SCALE}
				maxScale={MAX_SCALE}
				centerOnInit
				wheel={{ step: WHEEL_STEP }}
				doubleClick={{ mode: 'toggle' }}
				panning={{ disabled: !isZoomed }}
				onTransform={handleTransform}
			>
				{({ zoomIn, zoomOut, resetTransform }) => (
					<>
						<TransformComponent wrapperClass="zoomable-image-area" contentClass="zoomable-image-content">
							<img src={src} alt={alt} draggable={false} />
						</TransformComponent>
						<div className={styles.zoomableImageControls}>
							<IconButton
								label={t('preview.zoomOut')}
								icon={ZoomOut}
								isDisabled={!isZoomed}
								onClick={() => void zoomOut(BUTTON_STEP)}
							/>
							<IconButton
								label={t('preview.zoomIn')}
								icon={ZoomIn}
								isDisabled={isAtMost}
								onClick={() => void zoomIn(BUTTON_STEP)}
							/>
							<IconButton
								label={t('preview.zoomReset')}
								icon={RotateCcw}
								isDisabled={!isZoomed}
								onClick={() => void resetTransform()}
							/>
						</div>
					</>
				)}
			</TransformWrapper>
		</div>
	);
}
