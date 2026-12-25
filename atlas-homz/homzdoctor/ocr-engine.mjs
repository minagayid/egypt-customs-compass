// The reading engine, fetched the first time someone chooses an image.
//
// Tesseract compiled to WebAssembly, served from this site's own /vendor. It runs
// in the browser: the report never leaves the device. Nothing here is loaded on
// page load, and the promise is kept for the session so a second image does not
// download anything again.

export const ASSETS = {
  script: '/vendor/tesseract/tesseract.min.js',
  workerPath: '/vendor/tesseract/worker.min.js',
  corePath: '/vendor/tesseract/tesseract-core-simd-lstm.wasm.js',
  langPath: '/vendor/tesseract',
  lang: 'eng',
};

function loadScript(src) {
  return new Promise((resolve, reject) => {
    const el = document.createElement('script');
    el.src = src;
    el.onload = () => resolve();
    el.onerror = () => reject(new Error('engine_unavailable'));
    document.head.appendChild(el);
  });
}

let workerPromise = null;

export function getEngine() {
  if (!workerPromise) {
    workerPromise = (async () => {
      if (!window.Tesseract) await loadScript(ASSETS.script);
      const { createWorker, PSM } = window.Tesseract;
      const worker = await createWorker(ASSETS.lang, 1, {
        workerPath: ASSETS.workerPath,
        corePath: ASSETS.corePath,
        langPath: ASSETS.langPath,
        cachePath: 'homz-ocr',
      });
      /* One block of text, which is what a printed report page is. The measured
         layouts were read this way: it kept the columns apart and stopped the
         decimal points being lost. */
      await worker.setParameters({ tessedit_pageseg_mode: PSM.SINGLE_BLOCK });
      return (canvas) => worker.recognize(canvas);
    })().catch((err) => {
      workerPromise = null;
      throw err;
    });
  }
  return workerPromise;
}
