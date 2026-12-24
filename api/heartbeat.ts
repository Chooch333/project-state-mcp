// Public heartbeat (Build 27.1, BB-2026-10-07-stack-checks-claude-side).
//
// GET /api/heartbeat — unauthenticated, read-only, no tool or MCP surface. The cbrain
// stack checker (cbrain services/api/cron/stack-status.ts, every 15 min) reads it with
// its URL heartbeat check, so it can watch the Claude-run pieces without a Project State
// login of its own. It answers with timestamps, counts, booleans and one result word ONLY —
// never titles, text, slugs or ids.
//
//   { ok, checked_at, db_ok,
//     rules_inspector: { last_walk },   newest punch_checkpoints.created_at, agent='inspector'
//     rules_repairer:  { last_run },    newest punch_checkpoints.created_at, agent='repairer'
//                                       (or the newest repairer-authored punch note, if later —
//                                       runs before Build 27.1 left only notes)
//     night_runner:    { last_night, last_result },  newest night_runs row
//     expert_ce:       { last_receipt, last_run, picked, finished, fold_done },
//                                       last_receipt (Build 68, BB-2026-11-03-expert-ce) newest
//                                       notes.created_at on project slug 'expert-bench' whose
//                                       tags contain 'expert-ce' AND 'ce-receipt' and NOT
//                                       'ce-attempt' (a receipt that read more than 0 items).
//                                       The rest (BB-2026-12-22-truthful-lights) judge the newest
//                                       'ce-run' note at least 6 hours old: when it was filed, how
//                                       many experts it picked, how many of those filed a receipt
//                                       before the next run note, and whether the fold was done
//                                       within 24 hours. All four null when the run note can't be
//                                       read (lib/heartbeat-notes.ts).
//     step_in_scorer:  { last_receipt },  (Build 74, BB-2026-11-09-step-in-scorer) newest
//                                       notes.created_at on project slug 'total-harness' whose
//                                       tags contain 'step-in-receipt' and NOT 'step-in-attempt'
//                                       (a receipt that read more than 0 chats)
//     video_reader:    { last_run },    (BB-2026-11-23-stack-fix-video-reader) newest
//                                       notes.created_at on project slug 'world-graph' whose
//                                       tags are exactly ['video-reader'] — the run note the
//                                       Video Reader writes every night, quiet nights included.
//                                       Exact, so a build's session log that also carries the
//                                       tag (with session-log and others) never counts.
//     post_reader:     { last_run },    (BB-2026-12-22-truthful-lights) the same for the Post
//                                       Reader: tags exactly ['post-reader'].
//     rulings:         { counted_at, open_over_7_days, never_checked } }
//                                       (BB-2026-12-22-truthful-lights) newest 'landing-count' note
//                                       on 'total-harness', written by the night run (agent-library
//                                       skills/night-run step 6b (a2)). All null when it can't be read.
//
// A missing value is null, never omitted. On a database error: 200 with ok:false,
// db_ok:false and a short error string (no stack trace).

import type { IncomingMessage, ServerResponse } from 'http';
import { getSupabase } from '../lib/supabase';
import { expertRun, rulingsFrom, runToJudge, type ExpertRun, type NoteRow } from '../lib/heartbeat-notes';

const RESULT_WORDS = new Set(['built', 'skipped', 'stuck', 'deploy-red', 'interrupted', 'night-start']);

const EXPERT_CE_PROJECT_SLUG = 'expert-bench';
const STEP_IN_PROJECT_SLUG = 'total-harness';
const VIDEO_READER_PROJECT_SLUG = 'world-graph';
const POST_READER_PROJECT_SLUG = 'world-graph';
const RULINGS_PROJECT_SLUG = 'total-harness';

function iso(v: unknown): string | null {
  if (typeof v !== 'string' || v.length === 0) return null;
  const t = Date.parse(v);
  return Number.isFinite(t) ? new Date(t).toISOString() : null;
}

function later(a: string | null, b: string | null): string | null {
  if (a === null) return b;
  if (b === null) return a;
  return Date.parse(a) >= Date.parse(b) ? a : b;
}

async function newest(
  table: string,
  column: string,
  filter: [string, string] | null,
  extra = ''
): Promise<Record<string, any> | null> {
  const sb = getSupabase();
  let q: any = sb.from(table).select(column + (extra ? ', ' + extra : ''));
  if (filter) q = q.eq(filter[0], filter[1]);
  const { data, error } = await q.order(column, { ascending: false, nullsFirst: false }).limit(1);
  if (error) throw new Error(table + ': ' + error.message);
  return data && data.length > 0 ? (data[0] as Record<string, any>) : null;
}

// Newest note on a project (looked up by slug) whose tags contain every tag in `withTags`
// and not `withoutTag`. With `exact`, the note's tags must also hold nothing else (contains
// AND contained by `withTags`). The project id is used only inside this query — it never
// appears in the response.
async function newestTaggedNote(
  projectSlug: string,
  withTags: string[],
  withoutTag: string,
  exact = false
): Promise<Record<string, any> | null> {
  const sb = getSupabase();
  const proj = await sb.from('projects').select('id').eq('slug', projectSlug).limit(1);
  if (proj.error) throw new Error('projects: ' + proj.error.message);
  const projectId = proj.data && proj.data.length > 0 ? (proj.data[0] as any).id : null;
  if (!projectId) return null;
  let q: any = sb
    .from('notes')
    .select('created_at')
    .eq('project_id', projectId)
    .contains('tags', withTags)
    .not('tags', 'cs', '{' + withoutTag + '}');
  if (exact) q = q.containedBy('tags', withTags);
  const { data, error } = await q.order('created_at', { ascending: false, nullsFirst: false }).limit(1);
  if (error) throw new Error('notes: ' + error.message);
  return data && data.length > 0 ? (data[0] as Record<string, any>) : null;
}

// Newest expert-ce receipt note on the expert-bench project.
function newestExpertCeReceipt(): Promise<Record<string, any> | null> {
  return newestTaggedNote(EXPERT_CE_PROJECT_SLUG, ['expert-ce', 'ce-receipt'], 'ce-attempt');
}

// Newest step-in scorer receipt that read chats, on the total-harness project.
function newestStepInReceipt(): Promise<Record<string, any> | null> {
  return newestTaggedNote(STEP_IN_PROJECT_SLUG, ['step-in-receipt'], 'step-in-attempt');
}

// Newest Video Reader run note on the world-graph project: tags exactly ['video-reader'].
function newestVideoReaderRun(): Promise<Record<string, any> | null> {
  return newestTaggedNote(VIDEO_READER_PROJECT_SLUG, ['video-reader'], 'session-log', true);
}

// Newest Post Reader run note on the world-graph project: tags exactly ['post-reader'].
function newestPostReaderRun(): Promise<Record<string, any> | null> {
  return newestTaggedNote(POST_READER_PROJECT_SLUG, ['post-reader'], 'session-log', true);
}

// Notes on one project carrying every tag in `withTags` (session logs left out), newest first.
async function taggedNotes(
  projectSlug: string,
  withTags: string[],
  columns: string,
  limit: number,
  after?: string
): Promise<NoteRow[]> {
  const sb = getSupabase();
  const proj = await sb.from('projects').select('id').eq('slug', projectSlug).limit(1);
  if (proj.error) throw new Error('projects: ' + proj.error.message);
  const projectId = proj.data && proj.data.length > 0 ? (proj.data[0] as any).id : null;
  if (!projectId) return [];
  let q: any = sb
    .from('notes')
    .select(columns)
    .eq('project_id', projectId)
    .contains('tags', withTags)
    .not('tags', 'cs', '{session-log}');
  if (after) q = q.gt('created_at', after);
  const { data, error } = await q.order('created_at', { ascending: false, nullsFirst: false }).limit(limit);
  if (error) throw new Error('notes: ' + error.message);
  return (data ?? []) as NoteRow[];
}

// How the last settled Sunday run went (counts, a time and a yes/no; lib/heartbeat-notes.ts).
async function lastExpertRun(now: number): Promise<ExpertRun> {
  const runs = await taggedNotes(EXPERT_CE_PROJECT_SLUG, ['expert-ce', 'ce-run'], 'created_at, content', 10);
  const judged = runToJudge(runs, now);
  if (!judged) return expertRun([], [], [], now);
  const after = judged.run.created_at;
  const [receipts, folds] = await Promise.all([
    taggedNotes(EXPERT_CE_PROJECT_SLUG, ['expert-ce', 'ce-receipt'], 'created_at, tags', 1000, after),
    taggedNotes(EXPERT_CE_PROJECT_SLUG, ['expert-ce', 'ce-fold'], 'created_at, content', 50, after),
  ]);
  return expertRun(runs, receipts, folds, now);
}

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Access-Control-Allow-Origin', '*');

  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.statusCode = 405;
    res.setHeader('Allow', 'GET, HEAD');
    res.end(JSON.stringify({ ok: false, error: 'Method not allowed' }));
    return;
  }

  const checkedAt = new Date().toISOString();
  try {
    const [inspector, repairerCp, repairerNote, night, ceReceipt, stepInReceipt, videoReaderRun, ceRun, postReaderRun, landingCount] = await Promise.all([
      newest('punch_checkpoints', 'created_at', ['agent', 'inspector']),
      newest('punch_checkpoints', 'created_at', ['agent', 'repairer']),
      newest('punch_item_notes', 'created_at', ['author', 'repairer']),
      newest('night_runs', 'created_at', null, 'result'),
      newestExpertCeReceipt(),
      newestStepInReceipt(),
      newestVideoReaderRun(),
      lastExpertRun(Date.parse(checkedAt)),
      newestPostReaderRun(),
      taggedNotes(RULINGS_PROJECT_SLUG, ['landing-count'], 'created_at, content', 1),
    ]);
    const lastResult = night && typeof night.result === 'string' && RESULT_WORDS.has(night.result) ? night.result : null;
    const body = {
      ok: true,
      checked_at: checkedAt,
      db_ok: true,
      rules_inspector: { last_walk: iso(inspector?.created_at) },
      rules_repairer: { last_run: later(iso(repairerCp?.created_at), iso(repairerNote?.created_at)) },
      night_runner: { last_night: iso(night?.created_at), last_result: lastResult },
      expert_ce: { last_receipt: iso(ceReceipt?.created_at), ...ceRun },
      step_in_scorer: { last_receipt: iso(stepInReceipt?.created_at) },
      video_reader: { last_run: iso(videoReaderRun?.created_at) },
      post_reader: { last_run: iso(postReaderRun?.created_at) },
      rulings: rulingsFrom(landingCount[0]),
    };
    res.statusCode = 200;
    res.end(req.method === 'HEAD' ? undefined : JSON.stringify(body));
  } catch (e: any) {
    const msg = String(e?.message ?? e ?? 'database error').split('\n')[0].slice(0, 200);
    const body = {
      ok: false,
      checked_at: checkedAt,
      db_ok: false,
      error: msg,
      rules_inspector: { last_walk: null },
      rules_repairer: { last_run: null },
      night_runner: { last_night: null, last_result: null },
      expert_ce: { last_receipt: null, ...expertRun([], [], [], 0) },
      step_in_scorer: { last_receipt: null },
      video_reader: { last_run: null },
      post_reader: { last_run: null },
      rulings: rulingsFrom(null),
    };
    res.statusCode = 200;
    res.end(req.method === 'HEAD' ? undefined : JSON.stringify(body));
  }
}
