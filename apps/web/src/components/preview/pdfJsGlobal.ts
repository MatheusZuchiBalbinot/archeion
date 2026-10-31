import * as pdfjs from 'pdfjs-dist';
// oxlint-disable-next-line import/default -- `?url` is Vite's: it turns the import into the file's address, which the linter cannot resolve.
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

// pdf.js's viewer module reads the library from this global as it loads, so this module runs
// first (it is imported before the viewer in `pdfViewerModule`).
pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;
Object.assign(globalThis, { pdfjsLib: pdfjs });

export { pdfjs };
