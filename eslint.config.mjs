/* The page scripts are hand-written and shipped as they are, in eight
   languages, with no bundler to catch a name that does not exist. node --check
   only proves a file parses. These three rules catch the failures that parse
   and then break at runtime in one language only. */
const BROWSER = Object.fromEntries([
  'window', 'document', 'localStorage', 'sessionStorage', 'fetch', 'console', 'navigator', 'location',
  'history', 'screen', 'devicePixelRatio', 'requestAnimationFrame', 'cancelAnimationFrame', 'setTimeout',
  'clearTimeout', 'setInterval', 'clearInterval', 'URL', 'URLSearchParams', 'Blob', 'File', 'FileReader',
  'FormData', 'Image', 'Audio', 'AbortController', 'AbortSignal', 'IntersectionObserver', 'MutationObserver',
  'ResizeObserver', 'CustomEvent', 'Event', 'KeyboardEvent', 'MouseEvent', 'HTMLElement', 'Node', 'NodeList',
  'performance', 'crypto', 'structuredClone', 'TextEncoder', 'TextDecoder', 'atob', 'btoa', 'matchMedia',
  'getComputedStyle', 'alert', 'confirm', 'prompt', 'open', 'close', 'scrollTo', 'innerWidth', 'innerHeight',
  'indexedDB', 'caches', 'self', 'globalThis', 'DOMParser', 'XMLHttpRequest', 'WebSocket', 'Worker',
  'Uint8Array', 'Uint16Array', 'Int8Array', 'Int16Array', 'Int32Array', 'Uint32Array', 'Float32Array',
  'Float64Array', 'ArrayBuffer', 'DataView', 'WebAssembly', 'Notification', 'ServiceWorker',
  'requestIdleCallback', 'visualViewport', 'speechSynthesis', 'SpeechSynthesisUtterance', 'print',
  'createImageBitmap', 'OffscreenCanvas', 'CanvasRenderingContext2D', 'ImageData', 'Path2D',
].map((name) => [name, 'readonly']));

export default [
  {
    /* Vendored, not ours to lint. */
    ignores: ['atlas-pages/three.core.js', 'atlas-pages/three.module.js'],
  },
  {
    files: ['atlas-pages/**/*.js'],
    languageOptions: {
      ecmaVersion: 'latest',
      sourceType: 'script',
      globals: BROWSER,
    },
    rules: {
      'no-undef': 'error',
      'no-unused-vars': ['error', { args: 'none', caughtErrors: 'none' }],
      'no-redeclare': 'error',
    },
  },
  {
    /* The page scripts that are modules: the two gallery scripts, the OBJ reader they and
       ProCAD share, and procad.js, which imports it. */
    files: ['atlas-pages/anatomy-gallery.js', 'atlas-pages/anatomy-library.js',
            'atlas-pages/mesh-obj.js', 'atlas-pages/procad.js'],
    languageOptions: { ecmaVersion: 'latest', sourceType: 'module', globals: BROWSER },
    rules: {
      'no-undef': 'error',
      'no-unused-vars': ['error', { args: 'none', caughtErrors: 'none' }],
      'no-redeclare': 'error',
    },
  },
];
