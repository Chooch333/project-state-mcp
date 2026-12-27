// The short form of a Next steps card (BB-2026-12-22-short-card-list).
//
// Pure functions, no imports, so scripts/verify-threads-view.ts can run them alone.
// The short form is for finding a card. Before acting on, quoting or closing one,
// open it in full: list_open_threads with thread_keys.

export const NEXT_STEP_MAX = 200;
export const CHAT_LABEL_MAX = 80;

// Cuts by whole characters, so an emoji is never split in half.
function cut(text: string, max: number): string {
  const chars = Array.from(text);
  return chars.length > max ? chars.slice(0, max).join('') : text;
}

// Null, undefined, '' and empty lists are left out of a short card.
function isEmpty(v: unknown): boolean {
  return v === null || v === undefined || v === '' || (Array.isArray(v) && v.length === 0);
}

export function shortCard(row: Record<string, any>): Record<string, any> {
  const nextStep = typeof row.next_step === 'string' ? row.next_step : '';
  const shown = cut(nextStep, NEXT_STEP_MAX);
  const chats: any[] = Array.isArray(row.chats) ? row.chats : [];
  const card: Record<string, any> = {
    thread_key: row.thread_key,
    plain_name: row.plain_name,
    project: row.project,
    kind: row.kind,
    waiting_on: row.waiting_on,
    status: row.status !== 'open' ? row.status : undefined,
    next_step: shown,
    next_step_cut: shown !== nextStep ? true : undefined,
    opened_at: row.opened_at,
    moved_at: row.moved_at,
    checked_at: row.checked_at,
    verdict: row.context?.verdict,
    chat_labels: chats
      .map((c) => (typeof c?.label === 'string' ? cut(c.label, CHAT_LABEL_MAX) : ''))
      .filter((label) => label !== ''),
  };
  return Object.fromEntries(Object.entries(card).filter(([, v]) => !isEmpty(v)));
}
