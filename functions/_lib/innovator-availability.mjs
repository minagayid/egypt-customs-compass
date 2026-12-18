/**
 * Whether a record exists, and whether we could read it, are two different answers.
 *
 * A register can tell us five different things about a publication, and the page used
 * to show one shape for all of them. These are the states, with the EPO publication
 * authority-file statuses that produce three of them:
 *
 *   present        the record exists and the fields we show were read
 *   unreadable     the record exists but its text (claims, abstract) could not be read
 *   withdrawn      status W: the publication was withdrawn
 *   number_unused  status N: the number was never used, so there is no publication
 *   document_missing status M: the publication exists in the register but the document
 *                  file is missing, so nothing can be read from it
 *   snapshot_miss  a dated snapshot was searched and did not contain the record
 *   timeout        the register did not answer in time; we do not know
 *
 * Only number_unused is evidence that there is nothing there. A miss, a timeout, a
 * missing document and a withdrawn publication are not prior-art answers, and none of
 * them may be rendered as "no prior art".
 */

export const AVAILABILITY = Object.freeze({
  present: { state: 'present', exists: true, readable: true, label: 'Record present' },
  unreadable: { state: 'unreadable', exists: true, readable: false, label: 'Record present, text unreadable' },
  withdrawn: { state: 'withdrawn', exists: true, readable: false, label: 'Publication withdrawn' },
  number_unused: { state: 'number_unused', exists: false, readable: false, label: 'Number not used' },
  document_missing: { state: 'document_missing', exists: true, readable: false, label: 'Document missing' },
  snapshot_miss: { state: 'snapshot_miss', exists: null, readable: false, label: 'Not in this dated snapshot' },
  timeout: { state: 'timeout', exists: null, readable: false, label: 'Register did not answer' },
});

const BY_STATUS = { W: 'withdrawn', N: 'number_unused', M: 'document_missing' };

/** The state for one authority-file status code, or null when the code is unknown. */
export function stateForStatus(code) {
  const key = typeof code === 'string' ? code.trim().toUpperCase() : '';
  return BY_STATUS[key] ? AVAILABILITY[BY_STATUS[key]] : null;
}

/**
 * Build the availability object carried on a row and through export.
 * `snapshot` is the date of the snapshot the answer came from, when the source is dated.
 */
export function availability({ status, snapshot, readable, answered, retrieved } = {}) {
  const byStatus = stateForStatus(status);
  const base = byStatus
    || (answered === false ? AVAILABILITY.timeout : readable === false ? AVAILABILITY.unreadable : AVAILABILITY.present);
  /* The retrieval date travels on every record, present included: the register had
     this on a given day, and a record without that claims to be timeless. */
  return { ...base, status: status || '', snapshot: snapshot || '',
    retrieved: retrieved || new Date().toISOString().slice(0, 10) };
}

/** A record found in a dated snapshot but absent from it is not the same as absent. */
export function snapshotMiss(snapshot) {
  return { ...AVAILABILITY.snapshot_miss, status: '', snapshot: snapshot || '',
    retrieved: new Date().toISOString().slice(0, 10) };
}

/** The one line a page may print about a state. It never says "no prior art". */
export function availabilityNote(state) {
  switch (state) {
    case 'number_unused': return 'The register says this number was never used. That is not a statement about prior art.';
    case 'withdrawn': return 'This publication was withdrawn. The record exists; do not read it as a finding either way.';
    case 'document_missing': return 'The register holds this record but not its document, so no text could be read.';
    case 'snapshot_miss': return 'This dated snapshot does not contain the record. That is a miss, not an absence.';
    case 'timeout': return 'The register did not answer. Nothing is known about this record.';
    case 'unreadable': return 'The record exists but its claims or abstract could not be read.';
    default: return '';
  }
}
