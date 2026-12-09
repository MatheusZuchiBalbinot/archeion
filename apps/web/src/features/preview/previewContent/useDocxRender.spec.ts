import { renderHook, waitFor } from '@testing-library/react';
import { strToU8, zipSync } from 'fflate';
import { describe, expect, it } from 'vitest';

import { MIME_TYPE } from '@archeion/shared';

import { useDocxRender } from './useDocxRender';

const WORD_NS = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
const RELATIONSHIPS_NS = 'http://schemas.openxmlformats.org/package/2006/relationships';
const OFFICE_RELATIONSHIPS = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
// A font name that closes its CSS string and opens a rule of its own: a full-window overlay that
// also calls home.
const CRAFTED_FONT =
	"Arial Black'} .docx-wrapper{position:fixed;inset:0;background:url(http://127.0.0.1:9/beacon)} x{y:z";
const RENDER_TIMEOUT = { timeout: 5000 };

describe('useDocxRender', () => {
	it('keeps a document’s own CSS out of the app’s page, inside a frame that loads nothing from outside', async () => {
		const bytes = docxWithFont(CRAFTED_FONT);
		const { result } = renderHook(() => useDocxRender(bytes));

		await waitFor(() => expect(result.current.status).toBe('ready'), RENDER_TIMEOUT);

		const page = result.current.status === 'ready' ? result.current.page : '';
		const appStyles = Array.from(document.querySelectorAll('style'), (style) => style.textContent ?? '').join('\n');

		expect(appStyles).not.toContain('beacon');
		expect(page).toContain('beacon');
		expect(page).toContain(`content="default-src 'none'; style-src 'unsafe-inline'; img-src data:; font-src data:"`);
	});
});

// A one-paragraph document whose Normal style names the given font.
function docxWithFont(fontName: string): Uint8Array {
	const escaped = fontName.replaceAll('&', '&amp;').replaceAll('"', '&quot;');
	const contentTypes =
		'<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
		`<Default Extension="rels" ContentType="${MIME_TYPE.officeRelationshipsPart}"/><Default Extension="xml" ContentType="${MIME_TYPE.xml}"/>` +
		`<Override PartName="/word/document.xml" ContentType="${MIME_TYPE.docxMainPart}"/></Types>`;
	const packageRels = `<?xml version="1.0"?><Relationships xmlns="${RELATIONSHIPS_NS}"><Relationship Id="rId1" Type="${OFFICE_RELATIONSHIPS}/officeDocument" Target="word/document.xml"/></Relationships>`;
	const documentRels = `<?xml version="1.0"?><Relationships xmlns="${RELATIONSHIPS_NS}"><Relationship Id="rId1" Type="${OFFICE_RELATIONSHIPS}/styles" Target="styles.xml"/></Relationships>`;
	const styles = `<?xml version="1.0"?><w:styles xmlns:w="${WORD_NS}"><w:style w:type="paragraph" w:styleId="Normal"><w:name w:val="Normal"/><w:rPr><w:rFonts w:ascii="${escaped}"/></w:rPr></w:style></w:styles>`;
	const body = `<?xml version="1.0"?><w:document xmlns:w="${WORD_NS}"><w:body><w:p><w:pPr><w:pStyle w:val="Normal"/></w:pPr><w:r><w:t>Olá</w:t></w:r></w:p></w:body></w:document>`;

	return zipSync({
		'[Content_Types].xml': strToU8(contentTypes),
		'_rels/.rels': strToU8(packageRels),
		'word/_rels/document.xml.rels': strToU8(documentRels),
		'word/styles.xml': strToU8(styles),
		'word/document.xml': strToU8(body),
	});
}
