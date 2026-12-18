/* Scan retention, as code rather than a sentence in a policy document.
 *
 * The rule, decided 18 December 2026: a scan is kept while the case is open, and for
 * thirty days after the case closes, then it is deleted. Deletion on request at any
 * time, and deleting a case deletes its scan in the same operation.
 *
 * What is true today: DentaLoop reads an STL file in the browser and stores nothing.
 * The page says so in every language (stl_local in i18n.js), so there is no scan on a
 * server to expire, and the interface must not promise a retention period it does not
 * keep. storesScans() is false for that reason, and the page asks mayClaimRetention()
 * before it says anything about thirty days.
 *
 * The moment a scan is uploaded, the upload path asks this module for the expiry and
 * the delete path asks it for the keys, and the claim turns true in one place instead
 * of in a paragraph.
 */
(function (root, factory) {
  var api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.DentaScanRetention = api;
})(typeof self !== 'undefined' ? self : this, function () {

  var RETENTION_DAYS = 30;
  var DAY_MS = 86400000;

  /* Whether anything is stored at all. False until an upload path exists. */
  function storesScans() { return false; }

  /* The page may only state the retention period when something is actually stored. */
  function mayClaimRetention() { return storesScans(); }

  function isDate(s) {
    return typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !isNaN(Date.parse(s + 'T00:00:00Z'));
  }

  function asDate(v) {
    if (v instanceof Date) return new Date(Date.UTC(v.getUTCFullYear(), v.getUTCMonth(), v.getUTCDate()));
    if (isDate(v)) return new Date(v + 'T00:00:00Z');
    return null;
  }

  function iso(d) {
    return d.getUTCFullYear() + '-' + ('0' + (d.getUTCMonth() + 1)).slice(-2) + '-' + ('0' + d.getUTCDate()).slice(-2);
  }

  /* Closing a case starts the clock. Closing twice does not restart it: the first
   * close is the one that counts, because a late edit must not extend retention. */
  function closeCase(order, at) {
    var next = Object.assign({}, order);
    if (!next.closed_at) {
      var d = asDate(at || new Date());
      if (d) next.closed_at = iso(d);
    }
    return next;
  }

  /* The last day the scan is kept, inclusive. Null while the case is open: an open
   * case has no expiry, and a clock that runs while the case is open would delete a
   * scan the lab still needs. */
  function expiresAt(order) {
    if (!order || !order.closed_at) return null;
    var closed = asDate(order.closed_at);
    if (!closed) return null;
    return iso(new Date(closed.getTime() + RETENTION_DAYS * DAY_MS));
  }

  /* Expired means gone: on the expiry day itself the scan is still there, the day
   * after it is not. */
  function isExpired(order, now) {
    var at = expiresAt(order);
    if (!at) return false;
    var today = asDate(now || new Date());
    if (!today) return false;
    return today.getTime() > Date.parse(at + 'T00:00:00Z');
  }

  function daysLeft(order, now) {
    var at = expiresAt(order);
    if (!at) return null;
    var today = asDate(now || new Date());
    if (!today) return null;
    return Math.round((Date.parse(at + 'T00:00:00Z') - today.getTime()) / DAY_MS);
  }

  /* Every key a scan occupies. A scan record lists the files it owns, so a delete
   * cannot leave a file behind because the caller only knew about the case. */
  function scanKeys(caseId, files) {
    var keys = ['scan:' + caseId];
    (files || []).forEach(function (f) { keys.push('scan:' + caseId + ':' + f); });
    return keys;
  }

  /* The single plan a delete uses. It always contains the case and its scan, so
   * "delete the case" and "delete the scan" cannot drift apart. */
  function deletePlan(order, files) {
    var id = (order && order.id) || '';
    return { delete_case: true, case_key: 'case:' + id, scan_keys: scanKeys(id, files) };
  }

  return {
    RETENTION_DAYS: RETENTION_DAYS,
    storesScans: storesScans,
    mayClaimRetention: mayClaimRetention,
    closeCase: closeCase,
    expiresAt: expiresAt,
    isExpired: isExpired,
    daysLeft: daysLeft,
    scanKeys: scanKeys,
    deletePlan: deletePlan
  };
});
