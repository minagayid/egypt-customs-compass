// One module, not a copy. The clinical pipeline the page runs and the one the API runs are the
// same file, at lib/homz/disposition.mjs. The browser loads this route, the API imports this route, and
// both re-export the one module, so the day a rule changes the page and the server change
// together. Two copies kept in step by a test is how they came to disagree before.
export * from '../../../lib/homz/disposition.mjs';
