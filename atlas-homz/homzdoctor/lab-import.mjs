// The lab report box on the HomzDoctor case page: a file or a paste in, rows in
// the form out.
//
// The reading is /lib/homz/lab-report.mjs, on this device. This module owns only
// the box: what it says, what it shows before anything is added, and how many
// rows fit. Nothing is added until the person presses the second button, and the
// rows land in the same fields they would have typed into.

/* How many of the read rows go into the form. A report can carry more than the
   case route takes, so the answer says how many were left out rather than
   dropping them silently. */
// A manually confirmed OCR value accepts an explicit decimal only. Do not let
// Number() coerce hexadecimal, exponent notation, blanks, or ambiguous grouped commas.
export function parseManualLabValue(value) {
  const digits = '٠١٢٣٤٥٦٧٨٩';
  const raw = String(value ?? '').trim().replace(/[٠-٩]/g, d=>String(digits.indexOf(d))).replace(/٫/g,'.');
  if (!/^[+-]?(?:\d+(?:\.\d+)?|\.\d+|\d+,\d{1,2})$/.test(raw)) return null;
  const n = Number(raw.replace(',','.'));
  return Number.isFinite(n) ? n : null;
}
const rangeText = row => row.ref_uncertain ? row.ref_text || String(row.ref_low || '') :
  (row.ref_low != null || row.ref_high != null) ? [row.ref_low,row.ref_high].join('–') + (row.ref_unit ? ' ' + row.ref_unit : '') : '';
const blockingReference = got => (got.unread || []).some(x=>['detached_reference','conflicting_reference'].includes(x.reason));
export function takeRows(pending, current, max) {
  const room = Math.max(0, max - current);
  const take = pending.slice(0, room);
  return { take, rest: pending.length - take.length };
}

export function mountLabImport({ host, addLabRow, t, esc, max, save = () => {}, read = null, readImage = null, engine = null, ocrModule = null }) {
  if (!host) return null;
  const box = document.createElement('details');
  box.className = 'hd-lab-import';
  box.innerHTML = `<summary>${esc(t('labImport'))}</summary>
    <p class="hd-note">${esc(t('labImportHint'))}</p>
    <label class="filepick"><input type="file" accept=".pdf,.txt,.csv,image/*,application/pdf,text/plain,text/csv"><span class="filepick-btn">${esc(t('labImportPick'))}</span></label>
    <textarea rows="3" aria-label="${esc(t('labImportPaste'))}" placeholder="${esc(t('labImportPaste'))}"></textarea>
    <button type="button" class="btn ghost small" data-run>${esc(t('labImportRun'))}</button>
    <p class="hd-note" role="status" data-status></p>
    <div class="hd-lab-preview" data-preview hidden></div>`;
  host.appendChild(box);

  const file = box.querySelector('input[type="file"]');
  const paste = box.querySelector('textarea');
  const run = box.querySelector('[data-run]');
  const status = box.querySelector('[data-status]');
  const preview = box.querySelector('[data-preview]');
  const sayIt = (message, bad) => {
    status.textContent = message;
    status.classList.toggle('hd-warn', Boolean(bad));
  };
  let pending = [];

  const clearPreview = () => {
    preview.hidden = true;
    preview.textContent = '';
    pending = [];
  };

  /* What could not be read is shown with its own text. A medical page that silently
     returns eight rows for a report of nine is worse than one that says which line it
     could not read, and a page that says nothing was found after reading nine lines is
     worse still: the person is told their report is unreadable when it is not. */
  /* Rows the reader produced that the form had no room for. Same rule as the unread lines: the
     person is told which ones, in their own text, instead of a count that quietly shrank. */
  const showOverflow = (overflow) => {
    if (!Array.isArray(overflow) || !overflow.length) return;
    const note = document.createElement('p');
    note.className = 'hd-note hd-warn';
    note.textContent = t('labImportOverflow', { n: overflow.length, max });
    preview.appendChild(note);
    for (const item of overflow) {
      const line = document.createElement('p');
      line.className = 'hd-note';
      line.textContent = item.text;
      preview.appendChild(line);
    }
    preview.hidden = false;
  };

  const showUnread = (unread) => {
    if (!Array.isArray(unread) || !unread.length) return;
    const note = document.createElement('p');
    note.className = 'hd-note hd-warn';
    note.textContent = t('labImportUnread', { n: unread.length });
    preview.appendChild(note);
    for (const item of unread) {
      const line = document.createElement('p');
      line.className = 'hd-note';
      line.textContent = item.text;
      preview.appendChild(line);
    }
    preview.hidden = false;
  };

  /* A photograph or a scan. The engine is fetched the first time someone chooses
     an image and never before: 7 MB of reader on a page that mostly reads text
     would be a cost paid by everyone for a case few need. */
  const runImage = async (chosen) => {
    const labOcr = ocrModule || (await import('/lib/homz/lab-ocr.mjs'));
    const readPhoto = readImage || labOcr.readReportImage;
    const getEngine = engine || (await import('/homzdoctor/ocr-engine.mjs')).getEngine;
    sayIt(t('labOcrDownload'));
    const recognize = await getEngine();
    const got = await readPhoto({
      file: chosen,
      engine: recognize,
      onStatus: (step) => sayIt(step === 'prepare' ? t('labOcrPreparing') : t('labOcrReading')),
    });
    if (!got.ok) {
      sayIt(t('labOcrNone'), true);
      showUnread(got.unread);
      showOverflow(got.overflow);
      return;
    }
    /* The report beside the rows it produced. A row read at low confidence is not
       a row: its value is a box the person fills in, next to the crop it came
       from, so the number in the form is one a person confirmed. */
    const shot = document.createElement('img');
    shot.className = 'hd-lab-shot';
    shot.src = got.canvas.toDataURL('image/png');
    shot.alt = t('labOcrShotAlt');
    preview.appendChild(shot);
    const list = document.createElement('div');
    list.className = 'hd-lab-ocr-rows';
    preview.appendChild(list);
    pending = [];
    for (const row of got.rows) {
      const line = document.createElement('p');
      line.className = 'hd-lab-ocr-row';
      const name = document.createElement('span');
      name.textContent = row.name;
      line.appendChild(name);
      let valueEl;
      if (row.value == null) {
        valueEl = document.createElement('input');
        valueEl.type = 'text';
        valueEl.inputMode = 'decimal';
        valueEl.className = 'hd-lab-ocr-fill';
        valueEl.placeholder = t('labOcrFill');
        valueEl.setAttribute('aria-label', row.name);
        line.appendChild(valueEl);
        const why = document.createElement('span');
        why.className = 'hd-note hd-warn';
        why.textContent = row.reason === 'low_confidence' ? t('labOcrLow') : t('labOcrMissing');
        line.appendChild(why);
        const wanted = row;
        valueEl.addEventListener('input', () => {
          wanted.typed = parseManualLabValue(valueEl.value);
        });
      } else {
        valueEl = document.createElement('span');
        valueEl.textContent = ` ${row.value}${row.unit ? ' ' + row.unit : ''}`;
        line.appendChild(valueEl);
      }
      const range = rangeText(row);
      if (range) { const source = document.createElement('span'); source.className = 'hd-note'; source.textContent = range; line.appendChild(source); }
      const crop = labOcr.cropOf(got.canvas, row.box);
      if (crop) {
        const piece = document.createElement('img');
        piece.className = 'hd-lab-crop';
        piece.src = crop;
        piece.alt = t('labOcrCropAlt');
        line.appendChild(piece);
      }
      list.appendChild(line);
      pending.push(row);
    }
    const add = document.createElement('button');
    add.type = 'button';
    add.className = 'btn small';
    add.textContent = t('labImportAdd');
    add.addEventListener('click', () => {
      if (blockingReference(got)) { sayIt(t('labReferenceUnresolved'), true); return; }
      const ready = pending
        .map((r) => (r.value == null ? { ...r, value: r.typed } : r))
        .filter((r) => r.value != null && Number.isFinite(Number(r.value)));
      if (!ready.length) { sayIt(t('labOcrNothing'), true); return; }
      if (ready.length !== pending.length) { sayIt(t('labOcrUnresolved', {n: pending.length-ready.length}), true); return; }
      const current = document.querySelectorAll('#hd-labs .hd-lab-row').length;
      const { take, rest } = takeRows(ready, current, max);
      for (const row of take) {
        addLabRow(row.name, String(row.value), row.unit || '',
          row.ref_low != null ? String(row.ref_low) : '',
          row.ref_high != null ? String(row.ref_high) : '',
          row.marker ? row.marker.toUpperCase() : '', row.ref_unit || '');
      }
      sayIt(rest ? t('labImportFull', { max, n: take.length, rest }) : t('labImportAdded', { n: take.length }), rest > 0);
      clearPreview();
      save();
    });
    showUnread(got.unread);
    showOverflow(got.overflow);
    preview.appendChild(add);
    preview.hidden = false;
    sayIt(t('labImportFound', { n: pending.length }));
  };

  const runRead = async () => {
    run.disabled = true;
    sayIt(t('labImportReading'));
    clearPreview();
    try {
      const chosen = file.files && file.files[0];
      if (chosen && (/^image\//.test(chosen.type || '') || /\.(png|jpe?g|webp|bmp|heic)$/i.test(chosen.name || ''))) {
        await runImage(chosen);
        return;
      }
      const readReport = read || (await import('/lib/homz/lab-report.mjs')).readLabReport;
      const got = chosen
        ? await readReport({ name: chosen.name, type: chosen.type, bytes: new Uint8Array(await chosen.arrayBuffer()) })
        : await readReport({ text: paste.value });
      if (!got.ok) {
        sayIt(got.reason === 'no_text_layer' ? t('labImportScan') : t('labImportNone'), true);
        showUnread(got.unread);
        showOverflow(got.overflow);
        return;
      }
      pending = got.rows;
      for (const row of pending) {
        const line = document.createElement('p');
        const rawRange = rangeText(row);
        const range = rawRange ? ` (${rawRange})` : '';
        line.textContent = `${row.name} ${row.value}${row.unit ? ` ${row.unit}` : ''}${range}${row.marker ? ` ${row.marker.toUpperCase()}` : ''}`;
        preview.appendChild(line);
      }
      const add = document.createElement('button');
      add.type = 'button';
      add.className = 'btn small';
      add.textContent = t('labImportAdd');
      add.addEventListener('click', () => {
        if (blockingReference(got)) { sayIt(t('labReferenceUnresolved'), true); return; }
        const current = document.querySelectorAll('#hd-labs .hd-lab-row').length;
        const { take, rest } = takeRows(pending, current, max);
        for (const row of take) {
          addLabRow(row.name, String(row.value), row.unit || '',
            row.ref_low != null ? String(row.ref_low) : '',
            row.ref_high != null ? String(row.ref_high) : '',
            row.marker ? row.marker.toUpperCase() : '', row.ref_unit || '');
        }
        sayIt(rest
          ? t('labImportFull', { max, n: take.length, rest })
          : t('labImportAdded', { n: take.length }), rest > 0);
        clearPreview();
        save();
      });
      showUnread(got.unread);
      showOverflow(got.overflow);
      preview.appendChild(add);
      preview.hidden = false;
      sayIt(t('labImportFound', { n: pending.length }));
    } catch {
      sayIt(t('labImportNone'), true);
    } finally {
      run.disabled = false;
    }
  };

  run.addEventListener('click', runRead);
  return { box, run: runRead, say: sayIt };
}
