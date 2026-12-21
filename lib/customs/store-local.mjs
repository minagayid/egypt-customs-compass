// The node-side loaders: the tariff read from disk instead of over the network. Kept apart from
// store.mjs so that everything else in the engine can be loaded by a browser, where `node:fs`
// does not exist and the shards arrive by fetch.

import fs from 'node:fs';
import path from 'node:path';

import { linesFromRows, hs6MapFor, assembleShards } from './store.mjs';

export function createLocalStore({ egDir, headings }) {
  return async (ch) => {
    const rows = JSON.parse(fs.readFileSync(path.join(egDir, `ch-${ch}.json`), 'utf8'));
    return { lines: linesFromRows(rows), hs6: hs6MapFor(headings, ch) };
  };
}

// For the route: the same chapter files the page already serves.
export function createHttpStore({ baseUrl, headings, jurisdiction = 'eg' }) {
  return async (ch) => {
    const url = `${baseUrl}/data/tariffs/${jurisdiction}/chapters/ch-${ch}.json`;
    const res = await fetch(url, { cf: { cacheTtl: 86400 } });
    if (!res.ok) throw new Error(`chapter ${ch}: HTTP ${res.status}`);
    const rows = await res.json();
    return { lines: linesFromRows(rows), hs6: hs6MapFor(headings, ch) };
  };
}

export function loadJson(p) {
  return JSON.parse(fs.readFileSync(p, 'utf8'));
}

export function createLocalShardStore({ dir, headings }) {
  const base = path.dirname(dir);
  return async (ch, hs4s) => {
    const stats = JSON.parse(fs.readFileSync(path.join(base, 'heading-stats', `ch-${ch}.json`), 'utf8'));
    const parts = [];
    for (const hs4 of [...new Set(hs4s)]) {
      parts.push(JSON.parse(fs.readFileSync(path.join(base, 'headings', `ch-${ch}.${hs4}.json`), 'utf8')));
    }
    const { lines, tf } = assembleShards(parts);
    return { lines, tf, stats, hs6: hs6MapFor(headings, ch) };
  };
}
