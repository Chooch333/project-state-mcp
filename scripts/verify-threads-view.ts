/**
 * Verification for lib/threads-view.ts (BB-2026-12-22-short-card-list).
 *
 * The cards below are made up; their shape is a real open_threads row.
 *
 * Run: node --experimental-strip-types scripts/verify-threads-view.ts
 */
import assert from 'node:assert/strict';
import { shortCard, NEXT_STEP_MAX, CHAT_LABEL_MAX } from '../lib/threads-view.ts';

const full = {
  id: '00000000-0000-0000-0000-000000000000',
  thread_key: 'chat:garden-shed',
  kind: 'chat',
  plain_name: 'Garden shed plan',
  project: 'Home',
  campaign: null,
  next_step: 'Pick the roof colour.',
  waiting_on: 'you',
  links: [{ label: 'Plan', url: 'https://example.com/plan' }],
  chat_url: 'https://example.com/chat',
  chats: [{ label: 'Plan the shed', url: 'https://example.com/chat', role: 'last-worked-in' }],
  context: { stand: 'Drawn.', done: [], left: [], watch: [], recommend: 'Green.', verdict: 'open' },
  checked_at: '2026-12-26T07:00:00+00:00',
  opened_at: '2026-12-20T10:00:00+00:00',
  moved_at: '2026-12-21T10:00:00+00:00',
  status: 'open',
  closed_how: null,
  closed_at: null,
  reopened_at: null,
  source: 'chat',
  updated_at: '2026-12-26T07:00:00+00:00',
};

// Exactly the short fields, in order; nothing marked cut when nothing was.
const before = JSON.stringify(full);
assert.deepEqual(Object.entries(shortCard(full)), [
  ['thread_key', 'chat:garden-shed'],
  ['plain_name', 'Garden shed plan'],
  ['project', 'Home'],
  ['kind', 'chat'],
  ['waiting_on', 'you'],
  ['next_step', 'Pick the roof colour.'],
  ['opened_at', '2026-12-20T10:00:00+00:00'],
  ['moved_at', '2026-12-21T10:00:00+00:00'],
  ['checked_at', '2026-12-26T07:00:00+00:00'],
  ['verdict', 'open'],
  ['chat_labels', ['Plan the shed']],
]);
// The card passed in is not changed.
assert.equal(JSON.stringify(full), before);

// Only a closed card shows its status.
assert.equal('status' in shortCard(full), false);
assert.equal(shortCard({ ...full, status: 'done' }).status, 'done');

// Null and empty fields are left out, never sent as null.
const bare = shortCard({ ...full, project: null, checked_at: null, context: null, chats: [] });
for (const k of ['project', 'checked_at', 'verdict', 'chat_labels', 'next_step_cut']) {
  assert.equal(k in bare, false, k);
}
assert.equal('project' in shortCard({ ...full, project: '' }), false);
assert.equal('chat_labels' in shortCard({ ...full, chats: null }), false);

// The next step is cut at 200 characters and marked; exactly 200 is not cut.
const at = shortCard({ ...full, next_step: 'a'.repeat(NEXT_STEP_MAX) });
assert.deepEqual([at.next_step.length, 'next_step_cut' in at], [200, false]);
const over = shortCard({ ...full, next_step: 'a'.repeat(NEXT_STEP_MAX + 1) });
assert.deepEqual([over.next_step.length, over.next_step_cut], [200, true]);
// An emoji on the edge is kept whole.
const emoji = shortCard({ ...full, next_step: 'a'.repeat(199) + '\u{1F3E1}' + 'b' });
assert.deepEqual([emoji.next_step.endsWith('\u{1F3E1}'), emoji.next_step_cut], [true, true]);

// Every chat's label is kept, each cut at 80; one with no label is skipped.
const labels = shortCard({
  ...full,
  chats: [{ label: 'x'.repeat(CHAT_LABEL_MAX + 20) }, { label: 'Second' }, { url: 'https://example.com' }],
}).chat_labels;
assert.deepEqual([labels.length, labels[0].length, labels[1]], [2, 80, 'Second']);

console.log('threads-view: all checks passed');
