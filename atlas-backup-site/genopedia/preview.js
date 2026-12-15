'use strict';
const permitted = new Set(['P69905','P02768']);
const fields = 'accession,reviewed,protein_name,organism_name,organism_id';
const byId = (id) => document.getElementById(id);
const select = byId('accession'), button = byId('run'), status = byId('status'), record = byId('record');
function digestMetadata(tsv, expected, release) {
  const lines = tsv.trim().split(/\r?\n/);
  const header = 'Entry\tReviewed\tProtein names\tOrganism\tOrganism (ID)';
  if (tsv.length > 4096 || lines.length !== 2 || lines[0] !== header || !/^\d{4}_\d{2}$/.test(release || '')) throw new Error('Unexpected source format');
  const data = lines[1].split('\t');
  if (data.length !== 5 || data[0] !== expected || data[1] !== 'reviewed' || data[3] !== 'Homo sapiens (Human)' || data[4] !== '9606') throw new Error('Unexpected source identity');
  const protein = data[2].split(/\s*[([]/)[0];
  if (!protein || protein.length > 90) throw new Error('Unexpected source name');
  return {accession:data[0],reviewed:data[1],protein,organism:data[3],taxon:data[4],release,time:new Date().toISOString()};
}
byId('lookup').addEventListener('submit', async (event) => {
  event.preventDefault();
  if (button.disabled) return;
  const item = select.value;
  record.hidden = true;
  if (!permitted.has(item)) {status.textContent = 'Choose one of the two curated reference entries.'; return;}
  select.disabled = true; button.disabled = true; status.textContent = 'Retrieving live UniProtKB metadata…';
  try {
    const endpoint = new URL('https://rest.uniprot.org/uniprotkb/' + item);
    endpoint.search = new URLSearchParams({format:'tsv',fields});
    const response = await fetch(endpoint, {signal:AbortSignal.timeout(7000), credentials:'omit', redirect:'error', referrerPolicy:'no-referrer'});
    const kind = response.headers.get('content-type') || '';
    if (!response.ok || !/^(?:text\/plain\s*;\s*format=tsv|text\/tab-separated-values)(?:;|$)/i.test(kind)) throw new Error('Source unavailable');
    const data = digestMetadata(await response.text(), item, response.headers.get('x-uniprot-release'));
    for (const [key,value] of Object.entries(data)) byId('out-' + key).textContent = value;
    record.hidden = false;
    status.textContent = 'Live result from UniProtKB. Metadata only.';
  } catch {
    status.textContent = 'A valid UniProtKB result could not be verified. Please try again; no stale result is shown.';
  } finally {select.disabled = false; button.disabled = false;}
});
