import { Download } from 'lucide-react';
import { useRef, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import { qrCodeOf } from '@/domain/links/qrCode';

type LinkQrCodeProps = {
	readonly url: string;
	// What the link opens (a file, a folder): it names the saved image.
	readonly name: string;
};

const ICON_SIZE = 16;

/**
 * The new link as a QR code, to open it on a phone or print it ("send your photos here"), with a
 * button that saves it as an image. Always dark on white, whatever the theme: scanners need it.
 */
export default function LinkQrCode({ url, name }: LinkQrCodeProps): ReactElement {
	const { t } = useTranslation();
	const svgRef = useRef<SVGSVGElement>(null);
	const code = qrCodeOf(url);

	function handleSave(): void {
		const svg = svgRef.current;

		if (svg === null) {
			return;
		}

		const image = new Blob([new XMLSerializer().serializeToString(svg)], { type: 'image/svg+xml' });
		const address = URL.createObjectURL(image);
		const link = document.createElement('a');

		link.href = address;
		link.download = t('shares.qr.fileName', { name });
		link.click();
		URL.revokeObjectURL(address);
	}

	return (
		<figure className="link-qr">
			<svg
				ref={svgRef}
				xmlns="http://www.w3.org/2000/svg"
				viewBox={`0 0 ${String(code.size)} ${String(code.size)}`}
				shapeRendering="crispEdges"
				role="img"
				aria-label={t('shares.qr.label')}
			>
				<rect width={code.size} height={code.size} fill="#fff" />
				<path d={code.path} fill="#000" />
			</svg>
			<figcaption>
				<span>{t('shares.qr.hint')}</span>
				<button type="button" className="button button-secondary button-small" onClick={handleSave}>
					<Download size={ICON_SIZE} aria-hidden="true" />
					{t('shares.qr.save')}
				</button>
			</figcaption>
		</figure>
	);
}
