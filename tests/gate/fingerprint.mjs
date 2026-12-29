/**
 * One definition of a finding's identity.
 *
 * The gate decides whether a finding is new by comparing fingerprints, and baseline.mjs
 * decides whether a baseline entry still reproduces by comparing the same strings. When
 * those two lived in two files they could drift, and the failure would be silent in the
 * worst direction: every entry stops matching, so the baseline looks empty and everything
 * reads as a new finding, or entries quietly stop being checked. Numbers in the message
 * are normalised because a count or a width in prose is not part of what the defect is.
 */
export function fingerprint(f) {
  return [f.assertion, f.route, f.rule || f.selector || '', f.width || '', (f.message || '').replace(/\d+/g, '#').slice(0, 140)].join('|');
}
