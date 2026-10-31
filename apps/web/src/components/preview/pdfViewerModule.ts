// Loaded on demand, the first time a PDF opens: pdf.js, its viewer and the viewer's styles.
import { pdfjs } from './pdfJsGlobal';

import 'pdfjs-dist/web/pdf_viewer.css';

import * as viewer from 'pdfjs-dist/web/pdf_viewer.mjs';

export { pdfjs, viewer };
