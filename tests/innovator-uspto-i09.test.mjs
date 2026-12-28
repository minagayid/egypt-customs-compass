// I09 from Mina's Round 3 audit: the USPTO adapter conflated an application serial with a
// publication address, and its date fallbacks made a filing date and a grant date look alike.
//
// Two things a reader does with this row: follows the link, and compares the date to a cutoff.
// Both were being answered with the wrong fact - a Google Patents address built from the
// application serial resolves to nothing, and "date" could be any of three different events.

import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeUspto } from '../functions/_lib/innovator-uspto.mjs';

const row = (meta, extra = {}) => ({ applicationNumberText: '18123456', applicationMetaData: meta, ...extra });

test('an application is linked by its publication number, not by its serial', () => {
  const [r] = normalizeUspto({ patentFileWrapperDataBag: [row({
    inventionTitle: 'Dust detection on a solar panel',
    earliestPublicationNumber: '20230123456',
    earliestPublicationDate: '2023-05-04',
  })] });
  assert.equal(r.number, 'US18123456', 'the citation stays the application number');
  assert.equal(r.publicationNumber, 'US20230123456');
  assert.equal(r.url, 'https://patents.google.com/patent/US20230123456/en',
    'the address must be the publication number: ' + r.url);
});

test('an application with no stated publication number gets no address rather than a broken one', () => {
  const [r] = normalizeUspto({ patentFileWrapperDataBag: [row({
    inventionTitle: 'Dust detection on a solar panel', filingDate: '2021-01-08',
  })] });
  assert.equal(r.url, '', 'a fabricated address from the serial is worse than none: ' + r.url);
  assert.equal(r.number, 'US18123456');
});

test('a grant is linked by its patent number', () => {
  const [r] = normalizeUspto({ patentFileWrapperDataBag: [row({
    inventionTitle: 'Soiling sensor for photovoltaic modules', patentNumber: '11234567',
    grantDate: '2022-02-01', earliestPublicationNumber: '20210345678',
  })] });
  assert.equal(r.number, 'US11234567');
  assert.equal(r.url, 'https://patents.google.com/patent/US11234567/en');
});

test('the row says which date it is showing, and keeps all three', () => {
  const [granted, published, filed] = normalizeUspto({ patentFileWrapperDataBag: [
    row({ inventionTitle: 'A granted one', patentNumber: '11234567', grantDate: '2022-02-01', earliestPublicationDate: '2020-06-01', filingDate: '2019-01-02' }),
    row({ inventionTitle: 'A published one', earliestPublicationDate: '2023-05-04', filingDate: '2021-01-08' }),
    row({ inventionTitle: 'A filed one', filingDate: '2021-01-08' }),
  ] });
  assert.equal(granted.date, '2022-02-01');
  assert.equal(granted.dateBasis, 'grant');
  assert.deepEqual(granted.dates, { filing: '2019-01-02', publication: '2020-06-01', grant: '2022-02-01' });
  assert.equal(published.date, '2023-05-04');
  assert.equal(published.dateBasis, 'publication');
  assert.equal(filed.date, '2021-01-08');
  assert.equal(filed.dateBasis, 'filing', 'a filing date is named as a filing date, not left as "date"');
});
