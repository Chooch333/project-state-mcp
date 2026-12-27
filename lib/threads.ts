// Open threads — the Next steps list (Build 44, BB-2026-10-20-next-steps-dev-tab;
// checked status, chat links and projects: BB-2026-10-21-next-steps-panel rev 5).
//
// Every skill that leaves work open reports where it stands with `checkin`
// (rule: agent-library references/thread-checkin.md). The night runner re-checks
// open cards and writes `context` + `checked_at`. The list is read on cbrain's Dev tab.
//
// The database does the bookkeeping (table open_threads, trigger
// open_threads_before_write / open_threads_after_write):
//   - next_step / plain_name / any text inside context containing ids or codes
//     (TH-004, BB-2026...) are refused with "Write this without ids like TH-004 — say what it is."
//   - moved_at only moves, and a history row is only written, when next_step or
//     waiting_on actually changes. A context rewrite never moves the card.
// This module adds: no write at all when nothing changed, chats merged by url
// (never dropped), and reopening: a chat check-in on a done/dropped card opens it
// again (Charles picked the chat back up); a job check-in never does.
//
// project is set by Charles on cbrain's Dev tab, and by the Chief Engineer through
// set_card_project, which never replaces an existing project without a reason
// (Charles, 2026-11-25: "One of the tasks for the super is to organize cards into
// projects"). campaign is Charles's alone: no tool writes it. checkin still accepts
// project_label so older chats don't error, but ignores it.
//
// Reading (BB-2026-12-22-short-card-list): listOpenThreads has a short view for
// finding a card (lib/threads-view.ts) and thread_keys for opening cards in full.

import { SupabaseClient } from '@supabase/supabase-js';
import { plainDbError } from './overnight';
import { shortCard } from './threads-view';

type Args = Record<string, any>;

export const THREAD_KINDS = [
  'design-assist',
  'build-chat',
  'tech-discovery',
  'tech-review',
  'speed-run',
  'block-chat',
  'game-maker',
  'plan-review',
  'folder-chat',
  'job',
  'chat',
] as const;

// Closing out (Build 78, agent-library references/thread-checkin.md 0.4.0):
// a card waiting on Charles must be a real ask. These phrases mark a card
// that has nothing for him to do, so a waiting_on "you" check-in carrying
// one is refused.
export const NON_ASK_PHRASES = ['click done', 'nothing is left', 'nothing left', "when you've seen this", 'glance at'] as const;
export const NON_ASK_MESSAGE = 'Nothing here waits on Charles — close the card, or say what he must choose.';

export function nonAskPhrase(next_step: string): string | null {
  // Fold curly apostrophes so "when you’ve seen this" is caught too.
  const t = next_step.toLowerCase().replace(/[‘’]/g, "'");
  for (const p of NON_ASK_PHRASES) if (t.includes(p)) return p;
  return null;
}

export const WAITING_ON = ['you', 'claude', 'a-build', 'nobody'] as const;
export const CHAT_ROLES = ['designed-in', 'last-worked-in', 'build-session', 'other'] as const;
export const VERDICTS = ['open', 'looks-done', 'stale-reason'] as const;
const SOURCES = ['chat', 'sweep', 'job'] as const;

const THREAD_COLUMNS =
  'id, thread_key, kind, plain_name, project, campaign, next_step, waiting_on, links, chat_url, chats, context, checked_at, opened_at, moved_at, status, closed_how, closed_at, reopened_at, source, updated_at';

function reqText(args: Args, field: string): string {
  const v = args[field];
  if (typeof v !== 'string' || v.trim().length === 0) {
    throw new Error(`${field} is required (plain words).`);
  }
  return v.trim();
}

function readLinks(raw: unknown): { label: string; url: string }[] | undefined {
  if (raw === undefined || raw === null) return undefined;
  if (!Array.isArray(raw)) throw new Error('links must be a list of {label, url}.');
  return raw.map((l: any, i: number) => {
    const label = typeof l?.label === 'string' ? l.label.trim() : '';
    const url = typeof l?.url === 'string' ? l.url.trim() : '';
    if (!label || !url) throw new Error(`links[${i}] needs both label and url.`);
    return { label, url };
  });
}

type Chat = { label: string; url: string; role: string };

function readChats(raw: unknown): Chat[] | undefined {
  if (raw === undefined || raw === null) return undefined;
  if (!Array.isArray(raw)) throw new Error('chats must be a list of {label, url, role}.');
  return raw.map((c: any, i: number) => {
    const label = typeof c?.label === 'string' ? c.label.trim() : '';
    const url = typeof c?.url === 'string' ? c.url.trim() : '';
    const role = typeof c?.role === 'string' ? c.role.trim() : 'other';
    if (!label || !url) throw new Error(`chats[${i}] needs both label and url.`);
    if (!(CHAT_ROLES as readonly string[]).includes(role)) {
      throw new Error(`chats[${i}].role must be one of: ${CHAT_ROLES.join(', ')}.`);
    }
    return { label, url, role };
  });
}

// Merge by url: existing entries are never dropped; an incoming entry with a url
// already present updates that entry's label and role; new urls are appended.
function mergeChats(existing: Chat[], incoming: Chat[]): Chat[] {
  const out = existing.map((c) => ({ ...c }));
  for (const c of incoming) {
    const hit = out.find((e) => e.url === c.url);
    if (hit) {
      hit.label = c.label;
      hit.role = c.role;
    } else {
      out.push(c);
    }
  }
  return out;
}

type Line = { text: string; checked: boolean };
type Context = { stand: string; done: Line[]; left: Line[]; watch: Line[]; recommend: string; verdict: string };

function readLines(raw: unknown, field: string): Line[] {
  if (raw === undefined || raw === null) return [];
  if (!Array.isArray(raw)) throw new Error(`context.${field} must be a list of {text, checked}.`);
  return raw.map((l: any, i: number) => {
    const text = typeof l?.text === 'string' ? l.text.trim() : '';
    if (!text) throw new Error(`context.${field}[${i}] needs text.`);
    return { text, checked: l?.checked === true };
  });
}

// Clients holding an older tool schema send objects/lists as JSON text; accept that.
function maybeJson(raw: unknown): unknown {
  if (typeof raw !== 'string') return raw;
  const s = raw.trim();
  if (!s) return undefined;
  if (s.startsWith('{') || s.startsWith('[')) {
    try {
      return JSON.parse(s);
    } catch {
      return raw;
    }
  }
  return raw;
}

function readContext(input: unknown): Context | undefined {
  const raw = maybeJson(input);
  if (raw === undefined || raw === null) return undefined;
  if (typeof raw !== 'object' || Array.isArray(raw)) {
    throw new Error('context must be {stand, done, left, watch, recommend, verdict}.');
  }
  const r = raw as Record<string, any>;
  const stand = typeof r.stand === 'string' ? r.stand.trim() : '';
  if (!stand) throw new Error('context.stand is required: one sentence on where it stands.');
  const verdict = typeof r.verdict === 'string' ? r.verdict.trim() : 'open';
  if (!(VERDICTS as readonly string[]).includes(verdict)) {
    throw new Error(`context.verdict must be one of: ${VERDICTS.join(', ')}.`);
  }
  const ctx: Context = {
    stand,
    done: readLines(r.done, 'done'),
    left: readLines(r.left, 'left'),
    watch: readLines(r.watch, 'watch'),
    recommend: typeof r.recommend === 'string' ? r.recommend.trim() : '',
    verdict,
  };
  if (ctx.done.length + ctx.left.length + ctx.watch.length > 8) {
    throw new Error('Keep the status to 8 lines or fewer across done, left and watch.');
  }
  return ctx;
}

// Key-order-independent comparison (jsonb returns keys in its own order).
function canon(v: any): string {
  if (Array.isArray(v)) return '[' + v.map(canon).join(',') + ']';
  if (v && typeof v === 'object') {
    return '{' + Object.keys(v).sort().map((k) => JSON.stringify(k) + ':' + canon(v[k])).join(',') + '}';
  }
  return JSON.stringify(v ?? null);
}

function readCheckedAt(raw: unknown): string | undefined {
  if (raw === undefined || raw === null || raw === '') return undefined;
  if (typeof raw !== 'string' || isNaN(Date.parse(raw))) throw new Error('checked_at must be an ISO date-time.');
  return new Date(raw).toISOString();
}

export async function checkin(supabase: SupabaseClient, args: Args): Promise<string> {
  const thread_key = reqText(args, 'thread_key');
  const kind = reqText(args, 'kind');
  if (!(THREAD_KINDS as readonly string[]).includes(kind)) {
    throw new Error(`kind must be one of: ${THREAD_KINDS.join(', ')}.`);
  }
  // project_label is accepted (older chats still send it) but ignored: set_card_project sets a project.
  const plain_name = reqText(args, 'plain_name');
  const next_step = reqText(args, 'next_step');
  const waiting_on = reqText(args, 'waiting_on');
  if (!(WAITING_ON as readonly string[]).includes(waiting_on)) {
    throw new Error(`waiting_on must be one of: ${WAITING_ON.join(', ')}.`);
  }
  if (waiting_on === 'you' && nonAskPhrase(next_step) !== null) {
    throw new Error(NON_ASK_MESSAGE);
  }
  args = { ...args, links: maybeJson(args.links), chats: maybeJson(args.chats) };
  const links = readLinks(args.links);
  const chat_url =
    typeof args.chat_url === 'string' && args.chat_url.trim().length > 0 ? args.chat_url.trim() : undefined;
  const context = readContext(args.context);
  const checked_at = readCheckedAt(args.checked_at);
  let incomingChats = readChats(args.chats) ?? [];
  if (chat_url !== undefined && !incomingChats.some((c) => c.url === chat_url)) {
    incomingChats = [...incomingChats, { label: 'Chat', url: chat_url, role: 'last-worked-in' }];
  }
  const source = (SOURCES as readonly string[]).includes(args.source) ? args.source : 'chat';
  const reopen = args.reopen === true;

  const { data: existing, error: readErr } = await supabase
    .from('open_threads')
    .select(THREAD_COLUMNS)
    .eq('thread_key', thread_key)
    .maybeSingle();
  if (readErr) throw new Error(plainDbError(readErr.message));

  if (!existing) {
    const row: Record<string, any> = {
      thread_key,
      kind,
      plain_name,
      next_step,
      waiting_on,
      source,
      chats: incomingChats,
    };
    if (links !== undefined) row.links = links;
    if (chat_url !== undefined) row.chat_url = chat_url;
    if (context !== undefined) row.context = context;
    if (checked_at !== undefined) row.checked_at = checked_at;
    const { data, error } = await supabase.from('open_threads').insert(row).select(THREAD_COLUMNS).single();
    if (error) throw new Error(plainDbError(error.message));
    return JSON.stringify({ result: 'opened', thread: data }, null, 2);
  }

  // Auto-reopen (Charles 2026-10-23): a chat only checks in when Charles sends
  // it a message, so a chat check-in on a closed card means he picked that chat
  // back up — open it again, no remembering needed. Jobs (night runner, builds,
  // repairers) run without him and never reopen anything.
  // Belt and braces: a card of kind "job" is never auto-reopened, even if a
  // job forgot to send source "job".
  const autoReopen = source === 'chat' && kind !== 'job' && existing.kind !== 'job';
  if (existing.status !== 'open' && !reopen && !autoReopen) {
    return JSON.stringify(
      {
        result: 'closed-left-alone',
        note: `This thread was closed (${existing.status}${existing.closed_how ? ': ' + existing.closed_how : ''}). Nothing was changed: jobs never reopen a card.`,
        thread: existing,
      },
      null,
      2
    );
  }

  const patch: Record<string, any> = {};
  if (existing.kind !== kind) patch.kind = kind;
  if (existing.plain_name !== plain_name) patch.plain_name = plain_name;
  if (existing.next_step !== next_step) patch.next_step = next_step;
  if (existing.waiting_on !== waiting_on) patch.waiting_on = waiting_on;
  if (links !== undefined && canon(existing.links ?? []) !== canon(links)) patch.links = links;
  if (chat_url !== undefined && existing.chat_url !== chat_url) patch.chat_url = chat_url;
  if (incomingChats.length > 0) {
    const merged = mergeChats((existing.chats as Chat[]) ?? [], incomingChats);
    if (canon(merged) !== canon(existing.chats ?? [])) patch.chats = merged;
  }
  if (context !== undefined && canon(existing.context) !== canon(context)) patch.context = context;
  // A re-check records when it looked even if it found the same thing; it never moves the card.
  if (
    checked_at !== undefined &&
    (!existing.checked_at || Date.parse(checked_at) > Date.parse(existing.checked_at as string))
  ) {
    patch.checked_at = checked_at;
  }
  // A chat check-in takes ownership of a row the sweep made; the sweep never takes a chat's row.
  if (source === 'chat' && existing.source !== 'chat') patch.source = 'chat';
  if (existing.status !== 'open') {
    patch.status = 'open';
    patch.closed_how = null;
    patch.closed_at = null;
    patch.reopened_at = new Date().toISOString();
  }

  if (Object.keys(patch).length === 0) {
    return JSON.stringify(
      { result: 'unchanged', note: 'Same as before — nothing written; the list keeps the old line and its date.', thread: existing },
      null,
      2
    );
  }

  const { data, error } = await supabase
    .from('open_threads')
    .update(patch)
    .eq('id', existing.id)
    .select(THREAD_COLUMNS)
    .single();
  if (error) throw new Error(plainDbError(error.message));

  const moved = 'next_step' in patch || 'waiting_on' in patch;
  return JSON.stringify(
    {
      result: existing.status !== 'open' ? 'reopened' : moved ? 'moved' : 'details-updated',
      changed: Object.keys(patch),
      thread: data,
    },
    null,
    2
  );
}

export async function closeThread(supabase: SupabaseClient, args: Args): Promise<string> {
  const thread_key = reqText(args, 'thread_key');
  const closed_how = reqText(args, 'closed_how');
  const status = args.status === 'dropped' ? 'dropped' : 'done';

  const { data: existing, error: readErr } = await supabase
    .from('open_threads')
    .select('id, status')
    .eq('thread_key', thread_key)
    .maybeSingle();
  if (readErr) throw new Error(plainDbError(readErr.message));
  if (!existing) throw new Error(`No thread with key "${thread_key}". Use list_open_threads to see the keys.`);

  const { data, error } = await supabase
    .from('open_threads')
    .update({ status, closed_how, closed_at: new Date().toISOString() })
    .eq('id', existing.id)
    .select(THREAD_COLUMNS)
    .single();
  if (error) throw new Error(plainDbError(error.message));
  return JSON.stringify({ result: status, thread: data }, null, 2);
}

// One card's project, and nothing else. moved_at stays (the database moves it only when
// next_step or waiting_on changes). Nothing records who set a project, so any existing
// one counts as Charles's and is replaced only with a reason.
export async function setCardProject(supabase: SupabaseClient, args: Args): Promise<string> {
  const thread_key = reqText(args, 'thread_key');
  const project = reqText(args, 'project');
  const replace_reason = typeof args.replace_reason === 'string' ? args.replace_reason.trim() : '';

  const { data: existing, error: readErr } = await supabase
    .from('open_threads')
    .select('id, project')
    .eq('thread_key', thread_key)
    .maybeSingle();
  if (readErr) throw new Error(plainDbError(readErr.message));
  if (!existing) throw new Error(`No card with key "${thread_key}". Use list_open_threads to see the keys.`);

  const previous: string | null = existing.project ?? null;
  if (previous === project) {
    return JSON.stringify({ result: 'unchanged', thread_key, previous, project }, null, 2);
  }
  if (previous && !replace_reason) {
    throw new Error(
      `This card is already in the project "${previous}", which may be Charles's own choice. Nothing was changed. To move it, pass replace_reason: what about the work changed.`
    );
  }

  // Write only if the project is still the one just read, so a change Charles makes meanwhile is kept.
  const update = supabase.from('open_threads').update({ project }).eq('id', existing.id);
  const { data, error } = await (previous === null ? update.is('project', null) : update.eq('project', previous))
    .select('thread_key, project, moved_at')
    .maybeSingle();
  if (error) throw new Error(plainDbError(error.message));
  if (!data) throw new Error("This card's project was changed by someone else just now. Nothing was written; read the card again.");
  const out: Record<string, any> = { result: 'set', thread_key, previous, project: data.project, moved_at: data.moved_at };
  if (previous && replace_reason) out.replace_reason = replace_reason;
  return JSON.stringify(out, null, 2);
}

const VIEWS = ['short', 'full'] as const;
export const THREAD_KEYS_MAX = 50;

// undefined, null and '' all mean "not asked for".
function given(v: unknown): boolean {
  return v !== undefined && v !== null && v !== '';
}

function readThreadKeys(input: unknown): string[] | undefined {
  const raw = maybeJson(input);
  if (!given(raw)) return undefined;
  if (!Array.isArray(raw) || raw.some((k) => typeof k !== 'string' || k.trim().length === 0)) {
    throw new Error('thread_keys must be a list of card keys, e.g. ["chat:garden-shed"].');
  }
  const keys = [...new Set(raw.map((k: string) => k.trim()))];
  if (keys.length === 0) throw new Error('thread_keys is empty: name at least one card, or leave it out.');
  if (keys.length > THREAD_KEYS_MAX) {
    throw new Error(`thread_keys takes ${THREAD_KEYS_MAX} cards at most; you sent ${keys.length}.`);
  }
  return keys;
}

function readMovedSince(raw: unknown): string | undefined {
  if (!given(raw)) return undefined;
  if (typeof raw !== 'string' || !/^\d{4}-\d{2}-\d{2}/.test(raw.trim()) || isNaN(Date.parse(raw.trim()))) {
    throw new Error('moved_since must be a date or an ISO date-time, e.g. 2026-12-25 or 2026-12-25T18:00:00Z.');
  }
  return new Date(raw.trim()).toISOString();
}

export async function listOpenThreads(supabase: SupabaseClient, args: Args): Promise<string> {
  // Optional waiting_on filter (BB-2026-11-27-adv-106-waiting-on-filter): only cards
  // waiting on that party. Absent (undefined, null or empty) means no filter, as before.
  const waiting_on = given(args.waiting_on) ? args.waiting_on : undefined;
  if (waiting_on !== undefined && !(WAITING_ON as readonly string[]).includes(waiting_on)) {
    throw new Error(`waiting_on must be one of: ${WAITING_ON.join(', ')}.`);
  }
  // Options added by BB-2026-12-22-short-card-list. With none of them the reply is
  // exactly what it was before they existed.
  const view = given(args.view) ? args.view : undefined;
  if (view !== undefined && !(VIEWS as readonly string[]).includes(view)) {
    throw new Error(`view must be one of: ${VIEWS.join(', ')}.`);
  }
  const kind = given(args.kind) ? args.kind : undefined;
  if (kind !== undefined && !(THREAD_KINDS as readonly string[]).includes(kind)) {
    throw new Error(`kind must be one of: ${THREAD_KINDS.join(', ')}.`);
  }
  const moved_since = readMovedSince(args.moved_since);
  const thread_keys = readThreadKeys(args.thread_keys);

  // Named cards come back in full whatever their status; every other option is set aside, and said so.
  if (thread_keys !== undefined) {
    const { data, error } = await supabase
      .from('open_threads')
      .select(THREAD_COLUMNS)
      .in('thread_key', thread_keys)
      .order('opened_at', { ascending: true });
    if (error) throw new Error(plainDbError(error.message));
    const rows = data ?? [];
    const found = new Set(rows.map((r) => r.thread_key));
    const ignored = [
      view === 'short' ? 'view' : '',
      kind !== undefined ? 'kind' : '',
      moved_since !== undefined ? 'moved_since' : '',
      waiting_on !== undefined ? 'waiting_on' : '',
    ].filter((n) => n !== '');
    return JSON.stringify(
      {
        count: rows.length,
        order: 'oldest opened first',
        view: 'full',
        filters: { thread_keys },
        ...(ignored.length > 0 ? { ignored } : {}),
        not_found: thread_keys.filter((k) => !found.has(k)),
        threads: rows,
      },
      null,
      2
    );
  }

  let q = supabase.from('open_threads').select(THREAD_COLUMNS).order('opened_at', { ascending: true });
  if (args.include_closed !== true) q = q.eq('status', 'open');
  if (waiting_on !== undefined) q = q.eq('waiting_on', waiting_on);
  if (kind !== undefined) q = q.eq('kind', kind);
  if (moved_since !== undefined) q = q.gte('moved_at', moved_since);
  const { data, error } = await q;
  if (error) throw new Error(plainDbError(error.message));
  const rows = data ?? [];

  if (view === undefined && kind === undefined && moved_since === undefined) {
    return JSON.stringify(
      {
        count: rows.length,
        order: 'oldest opened first',
        threads: rows,
      },
      null,
      2
    );
  }

  const filters: Record<string, any> = {};
  if (args.include_closed === true) filters.include_closed = true;
  if (waiting_on !== undefined) filters.waiting_on = waiting_on;
  if (kind !== undefined) filters.kind = kind;
  if (moved_since !== undefined) filters.moved_since = moved_since;
  const reply = {
    count: rows.length,
    order: 'oldest opened first',
    view: view ?? 'full',
    ...(Object.keys(filters).length > 0 ? { filters } : {}),
    threads: view === 'short' ? rows.map(shortCard) : rows,
  };
  // The short view carries no indentation: it is read to find a card, and the spaces cost.
  return view === 'short' ? JSON.stringify(reply) : JSON.stringify(reply, null, 2);
}
