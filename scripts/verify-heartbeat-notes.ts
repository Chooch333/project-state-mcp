/**
 * Verification for lib/heartbeat-notes.ts (BB-2026-12-22-truthful-lights).
 *
 * The counts, times and note shapes are the real Sunday runs of 2026-12-13 and 2026-12-20;
 * the experts' names are replaced by e01, e02 … because this answer is public.
 *
 * Run: node --experimental-strip-types scripts/verify-heartbeat-notes.ts
 */
import assert from 'node:assert/strict';
import { expertRun, pickedFrom, rulingsFrom } from '../lib/heartbeat-notes.ts';

const slugs = (n: number) => Array.from({ length: n }, (_, i) => 'e' + String(i + 1).padStart(2, '0'));
const oldRun = (at: string, n: number) => ({
  created_at: at,
  content: `CE run — scheduled run, no fire text.\n\nExperts who run (index order, ${n}): ${slugs(n).join(', ')}.\nWhy (Verified tonight): …`,
});
const newRun = (at: string, picked: string[], reviewOnly: string[] = []) => ({
  created_at: at,
  content: `CE run\nExperts who run (rotation order, ${picked.length}): ${picked.join(', ')}\nce-run: ${JSON.stringify({ picked, review_only: reviewOnly, waiting: 33 })}`,
});
const receipts = (from: string, names: string[], extra: string[] = []) =>
  names.map((s, i) => ({
    created_at: new Date(Date.parse(from) + (i + 1) * 40_000).toISOString(),
    tags: ['expert-ce', 'ce-receipt', 'expert-' + s, ...extra],
  }));
const at = (iso: string) => Date.parse(iso);

const DEC13 = '2026-12-13T05:11:17.442Z';
const DEC20 = '2026-12-20T05:04:26.896Z';
const DEC27 = '2026-12-27T05:03:00.000Z';
const runs = [oldRun(DEC13, 35), oldRun(DEC20, 45)];
// 35 receipts on the 13th (16 of them attempts), then 6 on the 20th.
const allReceipts = [
  ...receipts(DEC13, slugs(35).slice(0, 19)),
  ...receipts('2026-12-13T05:25:00Z', slugs(35).slice(19), ['ce-attempt']),
  ...receipts(DEC20, slugs(6)),
];
const folds = [
  { created_at: '2026-12-13T05:39:17.891Z', content: 'CE fold — STARTED 2026-12-13 05:41 UTC by Run all' },
  { created_at: '2026-12-13T06:13:42.217Z', content: 'CE fold — 2026-12-13 01:15 Indianapolis. Run all.' },
];

// 2026-12-20: 6 of 45, no fold.
assert.deepEqual(expertRun(runs, allReceipts, folds, at('2026-12-21T12:00:00Z')), {
  last_run: DEC20, picked: 45, finished: 6, fold_done: false,
});
// 2026-12-13: 35 of 35, attempts counted, fold done.
assert.deepEqual(expertRun(runs.slice(0, 1), allReceipts, folds, at('2026-12-14T12:00:00Z')), {
  last_run: DEC13, picked: 35, finished: 35, fold_done: true,
});
// A run in progress: until the new note is 6 hours old the earlier result stands, and the
// new run's receipts never count toward it.
const mid = expertRun([oldRun(DEC13, 35), oldRun(DEC20, 45)], allReceipts, folds, at(DEC20) + 3600_000);
assert.deepEqual([mid.last_run, mid.picked, mid.finished], [DEC13, 35, 35]);
const six = { ...oldRun(DEC13, 45) };
assert.equal(expertRun([six, oldRun(DEC20, 45)], receipts(DEC20, slugs(6)), [], at(DEC20) + 3600_000).finished, 0);
assert.equal(expertRun(runs, allReceipts, folds, at(DEC20) + 6 * 3600_000).picked, 45);

// The new note shape: a review-only receipt never counts.
const picked = slugs(12);
const next = [newRun(DEC27, picked, ['r01', 'r02'])];
const done = [{ created_at: '2026-12-27T05:40:00Z', content: 'CE fold — done, 3 notes' }];
const later = at('2026-12-28T12:00:00Z');
assert.deepEqual(expertRun(next, receipts(DEC27, [...picked.slice(1), 'r01', 'r02']), done, later), {
  last_run: DEC27, picked: 12, finished: 11, fold_done: true,
});
// Two receipts for one expert count once.
assert.equal(expertRun(next, receipts(DEC27, ['e01', 'e01']), done, later).finished, 1);
// A stopped fold is not done; a done one after it is; one past 24 hours is not.
const stopped = { created_at: '2026-12-27T05:30:00Z', content: 'CE fold — stopped: Team Builder is not done' };
assert.equal(expertRun(next, [], [stopped], later).fold_done, false);
assert.equal(expertRun(next, [], [stopped, ...done], later).fold_done, true);
assert.equal(expertRun(next, [], [{ ...done[0], created_at: '2026-12-28T05:04:00Z' }], later).fold_done, false);

// An unreadable run note: everything null (the light reads grey), never an older run's result.
const NONE = { last_run: null, picked: null, finished: null, fold_done: null };
assert.deepEqual(expertRun([oldRun(DEC13, 35), { created_at: DEC20, content: 'CE run, list missing' }], allReceipts, folds, at('2026-12-21T12:00:00Z')), NONE);
assert.deepEqual(expertRun([], allReceipts, folds, later), NONE);
assert.equal(pickedFrom('Experts who run (index order, 2): e01, and some more').picked, null);
assert.equal(pickedFrom('ce-run: {"picked":[],"review_only":["r01"],"waiting":45}').picked, null);
// A broken last line falls back to the plain line, and still asks the fold to say done.
assert.deepEqual(pickedFrom('Experts who run (rotation order, 2): e01, e02\nce-run: {"picked":["e01",'), { picked: ['e01', 'e02'], machineLine: true });

// Rulings: the real note of 2026-12-23.
const count = { created_at: '2026-12-23T06:58:31.661Z', content: 'open over 7 days: 16 · never checked: 9' };
assert.deepEqual(rulingsFrom(count), { counted_at: count.created_at, open_over_7_days: 16, never_checked: 9 });
const NO_COUNT = { counted_at: null, open_over_7_days: null, never_checked: null };
assert.deepEqual(rulingsFrom({ ...count, content: 'could not count tonight' }), NO_COUNT);
assert.deepEqual(rulingsFrom(null), NO_COUNT);

console.log('heartbeat-notes: all checks passed');
