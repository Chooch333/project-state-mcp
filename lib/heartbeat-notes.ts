// Pure logic behind the heartbeat's Expert CE and rulings blocks
// (BB-2026-12-22-truthful-lights). No I/O: api/heartbeat.ts reads the notes and hands them in.
// The shapes read here are set by agent-library skills/expert-desk/references/ce-job.md
// ("The run's notes") and skills/night-run/SKILL.md step 6b (a2). Tests:
// scripts/verify-heartbeat-notes.ts.
//
// Only counts, times and one yes/no leave this file: the heartbeat is public, so never a slug.

export interface NoteRow {
  created_at: string;
  tags?: string[] | null;
  content?: string | null;
}

export interface ExpertRun {
  last_run: string | null;
  picked: number | null;
  finished: number | null;
  fold_done: boolean | null;
}

export interface Rulings {
  counted_at: string | null;
  open_over_7_days: number | null;
  never_checked: number | null;
}

const HOUR = 3600_000;
/** A run note younger than this may still be running; the run before it stands until then. */
export const RUN_SETTLED_MS = 6 * HOUR;
/** The fold has to land within this long after the run note. */
export const FOLD_WINDOW_MS = 24 * HOUR;

const NO_RUN: ExpertRun = { last_run: null, picked: null, finished: null, fold_done: null };
const NO_COUNT: Rulings = { counted_at: null, open_over_7_days: null, never_checked: null };
const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;

function ms(v: unknown): number | null {
  const t = typeof v === 'string' ? Date.parse(v) : NaN;
  return Number.isFinite(t) ? t : null;
}

function slugList(items: unknown[]): string[] | null {
  const out = new Set<string>();
  for (const i of items) {
    if (typeof i !== 'string' || !SLUG.test(i.trim())) return null;
    out.add(i.trim());
  }
  return out.size > 0 ? [...out] : null;
}

/**
 * The picked experts of a run note, or null when they can't be read (never a guess).
 * `machineLine` says whether the note has the `ce-run: {…}` line, readable or not.
 */
export function pickedFrom(content: string | null | undefined): { picked: string[] | null; machineLine: boolean } {
  const lines = String(content ?? '').split('\n').map((l) => l.trim());
  const machine = lines.filter((l) => l.startsWith('ce-run:')).pop();
  if (machine !== undefined) {
    try {
      const list = JSON.parse(machine.slice('ce-run:'.length)).picked;
      const picked = Array.isArray(list) ? slugList(list) : null;
      if (picked) return { picked, machineLine: true };
    } catch {
      // fall through to the plain line
    }
  }
  const plain = lines.map((l) => /^Experts who run \([^)]*\):\s*(.+)$/.exec(l)).find((m) => m !== null);
  const picked = plain ? slugList(plain[1].replace(/\.$/, '').split(',')) : null;
  return { picked, machineLine: machine !== undefined };
}

/** The run to judge (newest at least 6 hours old) and the run note right after it, if any. */
export function runToJudge(runs: NoteRow[], now: number): { run: NoteRow; next: NoteRow | null } | null {
  const sorted = runs.filter((r) => ms(r.created_at) !== null).sort((a, b) => ms(b.created_at)! - ms(a.created_at)!);
  const i = sorted.findIndex((r) => now - ms(r.created_at)! >= RUN_SETTLED_MS);
  return i < 0 ? null : { run: sorted[i], next: i > 0 ? sorted[i - 1] : null };
}

/** `receipts` = ce-receipt notes and `folds` = ce-fold notes since the judged run (extra rows are ignored). */
export function expertRun(runs: NoteRow[], receipts: NoteRow[], folds: NoteRow[], now: number): ExpertRun {
  const judged = runToJudge(runs, now);
  if (!judged) return NO_RUN;
  const { picked, machineLine } = pickedFrom(judged.run.content);
  if (!picked) return NO_RUN;
  const start = ms(judged.run.created_at)!;
  const end = judged.next ? ms(judged.next.created_at)! : Infinity;
  const within = (n: NoteRow, until: number) => {
    const t = ms(n.created_at);
    return t !== null && t > start && t < until;
  };
  const seen = new Set(receipts.filter((r) => within(r, end)).flatMap((r) => r.tags ?? []));
  const foldDone = folds.some((f) => {
    if (!within(f, start + FOLD_WINDOW_MS + 1)) return false;
    if (!machineLine) return true; // before 2026-12-23 a ce-fold note did not say done or stopped
    const first = String(f.content ?? '').split('\n')[0];
    return /\bdone\b/i.test(first) && !/\bstopped\b/i.test(first);
  });
  return {
    last_run: new Date(start).toISOString(),
    picked: picked.length,
    finished: picked.filter((s) => seen.has('expert-' + s)).length,
    fold_done: foldDone,
  };
}

/** The night run's count line, "open over 7 days: X · never checked: Y"; all null when it can't be read. */
export function rulingsFrom(note: NoteRow | null | undefined): Rulings {
  const at = ms(note?.created_at);
  const m = /^\s*open over 7 days:\s*(\d+)\s*·\s*never checked:\s*(\d+)\b/i.exec(String(note?.content ?? ''));
  if (at === null || !m) return NO_COUNT;
  return { counted_at: new Date(at).toISOString(), open_over_7_days: Number(m[1]), never_checked: Number(m[2]) };
}
