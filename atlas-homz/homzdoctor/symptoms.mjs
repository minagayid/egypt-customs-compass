// One module, not a copy. The list the page asks with and the list the API refuses with are the
// same file, at lib/homz/symptoms.mjs. The page loads this route and the route re-exports the one
// module, so the day a symptom word is added the page and the server both get it.
//
// This shim exists because the page's own imports are relative: app.js says './symptoms.mjs', and
// without this file that URL is 404 on the served site and the whole page module fails to load -
// which is exactly what happened on cbe22a60, where app.js imported './symptoms.mjs' and only
// lib/homz/symptoms.mjs was published.
export * from '../../lib/homz/symptoms.mjs';
