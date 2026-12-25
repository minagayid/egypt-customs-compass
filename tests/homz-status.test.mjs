import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {statusLine} from '../atlas-homz/homzdoctor/status.mjs';

const element = (attrs = {}) => {
  const dataset = {...attrs};
  return {textContent: '', dataset};
};

test('the status line writes the message and its state', () => {
  const live = element();
  const say = statusLine(live);
  say('Case saved.');
  assert.equal(live.textContent, 'Case saved.');
  assert.equal(live.dataset.state, 'ok');
  say('That did not work.', true);
  assert.equal(live.dataset.state, 'bad');
  say('');
  assert.equal(live.textContent, '');
  assert.equal(live.dataset.state, '');
});

test('the busy pin is the page decision: only a page that asks for it gets it', () => {
  const pinned = element({pin: 'busy'});
  statusLine(pinned)('Reading the file…');
  assert.equal(pinned.dataset.busy, '1');
  statusLine(pinned)('');
  assert.equal(pinned.dataset.busy, '');
  statusLine(pinned)('Something failed.', true);
  assert.equal(pinned.dataset.busy, '');

  const plain = element();
  statusLine(plain)('Reading the file…');
  assert.equal(plain.dataset.busy, undefined);
});

test('both HomzDoctor pages use the shared line and neither carries its own copy', () => {
  const app = readFileSync(new URL('../atlas-homz/homzdoctor/app.js', import.meta.url), 'utf8');
  const clinic = readFileSync(new URL('../atlas-homz/homzdoctor/clinic.js', import.meta.url), 'utf8');
  for (const source of [app, clinic]) {
    assert.match(source, /import \{ statusLine \} from '\.\/status\.mjs';/);
    assert.match(source, /const say = statusLine\(live\);/);
    assert.doesNotMatch(source, /function say\(/, 'a page still defines its own status line');
  }
});

test('the case page asks for the pin in its markup and the clinic page does not', () => {
  const app = readFileSync(new URL('../atlas-homz/homzdoctor/app/index.html', import.meta.url), 'utf8');
  const clinic = readFileSync(new URL('../atlas-homz/homzdoctor/clinic/index.html', import.meta.url), 'utf8');
  assert.match(app, /id="hd-live"[^>]*data-pin="busy"/);
  assert.doesNotMatch(clinic, /data-pin=/);
});
