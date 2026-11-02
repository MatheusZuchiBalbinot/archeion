import { RotateCcw, ZoomIn, ZoomOut } from 'lucide-react';
import { useState, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { TransformComponent, TransformWrapper } from 'react-zoom-pan-pinch';

import IconButton from '@/components/ui/IconButton/IconButton';

type ZoomableImageProps = {
	readonly src: string;
	readonly alt: string;
};

const MAX_SCALE = 6;
const WHEEL_STEP = 0.2;
const BUTTON_STEP = 0.5;
// The fit on screen: anything above it is zoomed (with room for rounding while it animates back).
const FIT_SCALE = 1;
const ZOOMED_ABOVE = 1.01;

/**
 * A photo that zooms with a pinch, the wheel or a double click, and pans while zoomed. Buttons do
 * the same for one finger or the keyboard. While zoomed, the area says so (`data-zoomed`), so a
 * drag to look around is not taken for a swipe to the next photo.
 */
export default function ZoomableImage({ src, alt }: ZoomableImageProps): ReactElement {
	const { t } = useTranslation();
	const [isZoomed, setIsZoomed] = useState(false);

	// Called on every frame of a zoom: setting the same answer again does not re-render.
	function handleTransform(_ref: unknown, state: { readonly scale: number }): void {
		setIsZoomed(state.scale > ZOOMED_ABOVE);
	}

	return (
		<div className="zoomable-image" data-zoomed={isZoomed ? '' : undefined}>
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
						<div className="zoomable-image-controls">
							<IconButton label={t('preview.zoomOut')} icon={ZoomOut} isDisabled={!isZoomed} onClick={() => void zoomOut(BUTTON_STEP)} />
							<IconButton label={t('preview.zoomIn')} icon={ZoomIn} onClick={() => void zoomIn(BUTTON_STEP)} />
							<IconButton label={t('preview.zoomReset')} icon={RotateCcw} isDisabled={!isZoomed} onClick={() => void resetTransform()} />
						</div>
					</>
				)}
			</TransformWrapper>
		</div>
	);
}
