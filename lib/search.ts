// Search over every saved row (BB-2026-12-22-search-every-record).
//
// search_state used to rank only the newest 200 rows of each kind. Now the database
// function search_rank (09-search-rank.sql) compares every row, one call per table, and
// this file blends, marks replaced decisions and fetches the fields to show.
//
//   score = similarity + a word bonus of at most WORD_BONUS_CAP
//
// If search_rank fails for a table, that table alone falls back to the old newest-200
// path (passed in by lib/handlers.ts) and the reply says so.

import { SupabaseClient } from '@supabase/supabase-js';

export interface SearchTable {
  entityType: string;
  table: string;
  fields: string;
  orderField: string;
}

export const SEARCH_TABLES: SearchTable[] = [
  { entityType: 'decision', table: 'decisions', fields: 'id, display_id, title, rationale, alternatives_considered, source, decided_at', orderField: 'decided_at' },
  { entityType: 'assumption', table: 'assumptions', fields: 'id, display_id, statement, alternatives, status, source', orderField: 'created_at' },
  { entityType: 'blocker', table: 'blockers', fields: 'id, display_id, question, context, answer, resolved_at, source', orderField: 'created_at' },
  { entityType: 'next_move', table: 'next_moves', fields: 'id, display_id, description, priority, estimated_effort, completed_at, source', orderField: 'created_at' },
  { entityType: 'plan', table: 'plans', fields: 'id, title, status, source', orderField: 'created_at' },
  { entityType: 'snapshot', table: 'status_snapshots', fields: 'id, display_id, narrative, source', orderField: 'created_at' },
  { entityType: 'note', table: 'notes', fields: 'id, display_id, content, topic, promoted_to_entity, promoted_to_id, source', orderField: 'created_at' },
  { entityType: 'lesson', table: 'lessons', fields: 'id, display_id, situation, lesson, applies_to, severity, source', orderField: 'created_at' },
];

// Rows asked for per table from each of the two rankings (closest, best words). Only ids
// and numbers travel, so this is generous.
const CANDIDATES_PER_TABLE = 200;
// A row at or under this closeness is left out, unless it holds one of the rare words.
const MIN_SIMILARITY = 0.3;
// word_score at which a row counts as a rare-word hit: roughly one word that no more than
// about 1 in 100 rows hold.
const RARE_WORD_SCORE = 0.3;
// The word bonus: WORD_BONUS_CAP * word_score, never more than WORD_BONUS_CAP.
const WORD_BONUS_CAP = 0.25;

export type SearchMode = 'full' | 'newest-200';

export interface Hit {
  entityType: string;
  table: string;
  id: string;
  similarity: number | null; // null: no question vector, or the row has no fingerprint
  wordScore: number | null;  // null: found by the newest-200 path, which has no word score
  score: number;
}

export interface Replacement {
  id: string;
  display_id: string | null;
  title: string;
}

interface DecisionLink extends Replacement {
  supersedes: string;
  project_id: string;
}

export interface SearchInput {
  query: string;
  queryVector: string | null; // pgvector text form; null when no fingerprint could be made
  projectId: string | null;
  entityTypes?: string[];
  limit: number;
  // The old path: closeness of the newest 200 rows of one table.
  newest200: (t: SearchTable) => Promise<{ id: string; similarity: number }[]>;
  // Closeness of one stored fingerprint to the question.
  closeness: (embedding: unknown) => number;
}

export interface SearchOutput {
  rows: Record<string, any>[]; // display fields plus entity_type, project_id and the scores
  rowsSearched: Record<string, number>;
  searchMode: Record<string, SearchMode>;
  notices: string[];
}

export function blend(similarity: number | null, wordScore: number, hasVector: boolean): number {
  if (!hasVector) return wordScore;
  const bonus = WORD_BONUS_CAP * Math.min(1, wordScore);
  // A row still waiting for its fingerprint is ranked as if it were just at the cut-off.
  return (similarity ?? MIN_SIMILARITY) + bonus;
}

export function keep(similarity: number | null, wordScore: number, hasVector: boolean): boolean {
  if (!hasVector) return wordScore > 0;
  return (similarity ?? 0) > MIN_SIMILARITY || wordScore >= RARE_WORD_SCORE;
}

/**
 * For every replaced decision, the newest decisions that replaced it. Follows the
 * supersedes links to the end of each chain (never the dates), allows several
 * replacements, and stops on loops.
 */
export function newestReplacements<T extends Replacement & { supersedes: string }>(links: T[]): Map<string, T[]> {
  const next = new Map<string, T[]>();
  for (const l of links) {
    if (l.id === l.supersedes) continue;
    next.set(l.supersedes, [...(next.get(l.supersedes) ?? []), l]);
  }
  const out = new Map<string, T[]>();
  for (const start of next.keys()) {
    const seen = new Set<string>([start]);
    const ends: T[] = [];
    const queue = [...next.get(start)!];
    while (queue.length > 0) {
      const l = queue.shift()!;
      if (seen.has(l.id)) continue;
      seen.add(l.id);
      const after = next.get(l.id);
      if (after) queue.push(...after);
      else ends.push(l);
    }
    // Only a loop has no end; then name the direct replacements.
    out.set(start, ends.length > 0 ? ends : next.get(start)!);
  }
  return out;
}

/**
 * Takes hits best first and returns at most `limit`, each replaced decision directly
 * below what replaced it. A replacement that did not make the results on its own is
 * brought in through `lookup`; undefined means it is out of scope.
 */
export function placeReplaced(
  sorted: Hit[],
  limit: number,
  replacedBy: Map<string, Replacement[]>,
  lookup: (id: string) => Hit | undefined
): Hit[] {
  const out: Hit[] = [];
  const placed = new Set<string>();
  const add = (h: Hit) => {
    const key = h.table + ':' + h.id;
    if (placed.has(key) || out.length >= limit) return;
    placed.add(key);
    out.push(h);
  };
  for (const h of sorted) {
    if (out.length >= limit) break;
    if (h.table === 'decisions') {
      for (const r of replacedBy.get(h.id) ?? []) {
        // In a loop each one replaces the other; keep them in score order.
        if ((replacedBy.get(r.id) ?? []).some((x) => x.id === h.id)) continue;
        const hit = lookup(r.id);
        if (hit) add(hit);
      }
    }
    add(h);
  }
  return out;
}

// Every decision that replaces another one, over the whole table. Paged, because
// Supabase returns at most 1,000 rows a call without saying so.
async function decisionLinks(supabase: SupabaseClient): Promise<DecisionLink[]> {
  const page = 1000;
  const all: DecisionLink[] = [];
  for (let from = 0; ; from += page) {
    const { data, error } = await supabase
      .from('decisions')
      .select('id, display_id, title, supersedes, project_id')
      .not('supersedes', 'is', null)
      .order('id')
      .range(from, from + page - 1);
    if (error) throw new Error(error.message);
    all.push(...((data ?? []) as DecisionLink[]));
    if (!data || data.length < page) return all;
  }
}

function supersededTag(tags: unknown): string | null {
  if (!Array.isArray(tags)) return null;
  return tags.find((t) => t === 'superseded' || String(t).startsWith('superseded-by-')) ?? null;
}

export async function searchEveryRecord(supabase: SupabaseClient, input: SearchInput): Promise<SearchOutput> {
  const hasVector = input.queryVector !== null;
  const tables = SEARCH_TABLES.filter((t) => !input.entityTypes || input.entityTypes.includes(t.entityType));
  const rowsSearched: Record<string, number> = {};
  const searchMode: Record<string, SearchMode> = {};
  const notices: string[] = [];
  const all = new Map<string, Hit>(); // every candidate, also those under the cut-off
  const kept: Hit[] = [];

  const searchTable = async (t: SearchTable) => {
    const { data, error } = await supabase.rpc('search_rank', {
      p_table: t.table,
      p_query: input.queryVector,
      p_words: input.query,
      p_project: input.projectId,
      p_limit: CANDIDATES_PER_TABLE,
    });

    if (error || !Array.isArray(data) || data.length === 0) {
      console.error('search_rank failed for ' + t.table + ': ' + (error?.message ?? 'no rows'));
      const rows = await input.newest200(t);
      searchMode[t.table] = 'newest-200';
      rowsSearched[t.table] = rows.length;
      notices.push(t.table + ': searched the newest 200 only');
      for (const r of rows) {
        const hit: Hit = { entityType: t.entityType, table: t.table, id: r.id, similarity: r.similarity, wordScore: null, score: r.similarity };
        all.set(t.table + ':' + r.id, hit);
        if (r.similarity > MIN_SIMILARITY) kept.push(hit);
      }
      return;
    }

    searchMode[t.table] = 'full';
    rowsSearched[t.table] = Number(data[0].rows_searched);
    for (const r of data as any[]) {
      if (!r.id) continue; // the one row that only carries the count
      const similarity = r.similarity === null ? null : Number(r.similarity);
      const wordScore = Number(r.word_score ?? 0);
      const hit: Hit = { entityType: t.entityType, table: t.table, id: r.id, similarity, wordScore, score: blend(similarity, wordScore, hasVector) };
      all.set(t.table + ':' + r.id, hit);
      if (keep(similarity, wordScore, hasVector)) kept.push(hit);
    }
  };

  const wantsDecisions = tables.some((t) => t.table === 'decisions');
  const [links] = await Promise.all([
    wantsDecisions
      ? decisionLinks(supabase).catch((e: any) => {
          console.error('decision links: ' + e.message);
          notices.push('replaced decisions could not be checked');
          return [] as DecisionLink[];
        })
      : Promise.resolve([] as DecisionLink[]),
    ...tables.map(searchTable),
  ]);

  kept.sort((a, b) => b.score - a.score);
  const replacedBy = newestReplacements(links);

  // Replacements of the leading hits that the ranking itself did not return: fetch their
  // fingerprint so they carry a true closeness. Out-of-scope projects are never added.
  const missing = new Set<string>();
  for (const h of kept.slice(0, input.limit)) {
    if (h.table !== 'decisions') continue;
    for (const r of replacedBy.get(h.id) ?? []) {
      if (all.has('decisions:' + r.id)) continue;
      if (input.projectId && r.project_id !== input.projectId) continue;
      missing.add(r.id);
    }
  }
  if (missing.size > 0) {
    const { data, error } = await supabase.from('decisions').select('id, embedding').in('id', Array.from(missing));
    if (error) throw new Error('decision search: ' + error.message);
    for (const r of (data ?? []) as any[]) {
      const similarity = hasVector && r.embedding ? input.closeness(r.embedding) : null;
      all.set('decisions:' + r.id, { entityType: 'decision', table: 'decisions', id: r.id, similarity, wordScore: 0, score: blend(similarity, 0, hasVector) });
    }
  }

  const top = placeReplaced(kept, input.limit, replacedBy, (id) => all.get('decisions:' + id));

  // Display fields, by id.
  const shown = new Map<string, any>();
  await Promise.all(
    tables.map(async (t) => {
      const ids = top.filter((h) => h.table === t.table).map((h) => h.id);
      if (ids.length === 0) return;
      const { data, error } = await supabase.from(t.table).select(t.fields + ', tags, project_id, created_at').in('id', ids);
      if (error) throw new Error(t.entityType + ' search: ' + error.message);
      for (const r of (data ?? []) as any[]) shown.set(t.table + ':' + r.id, r);
    })
  );

  const rows: Record<string, any>[] = [];
  for (const h of top) {
    const row = shown.get(h.table + ':' + h.id);
    if (!row) continue; // deleted between the two reads
    const by = h.table === 'decisions' ? replacedBy.get(h.id) ?? [] : [];
    const tag = supersededTag(row.tags);
    rows.push({
      entity_type: h.entityType,
      similarity: h.similarity === null ? null : Number(h.similarity.toFixed(4)),
      score: Number(h.score.toFixed(4)),
      word_score: h.wordScore === null ? null : Number(h.wordScore.toFixed(4)),
      ...(by.length > 0 || tag
        ? {
            replaced: true,
            replaced_by: by.map((r) => ({ id: r.id, display_id: r.display_id, title: r.title })),
            ...(tag ? { replaced_tag: tag } : {}),
          }
        : {}),
      ...row,
    });
  }

  return { rows, rowsSearched, searchMode, notices };
}
