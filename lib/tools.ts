// Tool schemas exposed to MCP clients.
// Each entry defines name, description, and input schema (JSON Schema).

export const TOOLS = [
  {
    name: 'describe_capabilities',
    description: 'Returns a compact self-description of this MCP: what it is for, what entities it tracks, what standing principles govern behavior, what tool categories exist, currently-registered projects, and tips for using it well. Call this FIRST in a new chat if you are unfamiliar with this system — one call gives you the full picture instead of reading 30+ tool descriptions piecemeal. Safe to call anytime; no side effects.',
    inputSchema: {
      type: 'object',
      properties: {},
    },
  },
  {
    name: 'get_project_dashboard',
    description: 'AT-A-GLANCE summary of a project. Returns a fixed-shape dashboard: one-sentence status, top urgent blocker, top urgent next_move, what is new in the last 7 days, and counts. Use this when the person asks anything resembling "how is X going," "what is up with X," "give me a rundown on X," "state of X." Prefer this over get_project_state for quick overviews; use get_project_state only when they explicitly want the full dump.',
    inputSchema: {
      type: 'object',
      properties: {
        project_slug: { type: 'string' },
      },
      required: ['project_slug'],
    },
  },
  {
    name: 'get_activity',
    description: 'Timeline of what happened in a date range. Returns a chronological list of events: decisions added/superseded, assumptions added/confirmed/invalidated, blockers raised/resolved, next_moves added/completed, plans added/status-changed, notes added, lessons added, status snapshots written. Use when the person asks anything like "what did we do last week," "catch me up on X since Wednesday," "what has changed in the last 4 days." Default window is the last 7 days if no since or relative_days is given. SCOPE: you must pass project_slug to see one project, or all_projects=true to explicitly see all projects. Omitting both is an error — this prevents accidental cross-project leakage.',
    inputSchema: {
      type: 'object',
      properties: {
        project_slug: { type: 'string', description: 'Limit to one project.' },
        all_projects: { type: 'boolean', description: 'Explicitly opt into cross-project activity. Set true ONLY when the user explicitly wants activity across every project.' },
        since: { type: 'string', description: 'ISO date/datetime for start of window. If omitted, uses relative_days.' },
        until: { type: 'string', description: 'ISO date/datetime for end of window. Defaults to now.' },
        relative_days: { type: 'number', description: 'Shortcut for since = now - N days. Default 7. Ignored if since is set.' },
        entity_types: {
          type: 'array',
          items: { type: 'string', enum: ['decision', 'assumption', 'blocker', 'next_move', 'plan', 'snapshot', 'note', 'lesson'] },
        },
        event_types: {
          type: 'array',
          items: { type: 'string', enum: ['added', 'completed', 'resolved', 'confirmed', 'invalidated', 'superseded', 'plan_status_changed'] },
        },
        limit: { type: 'number', description: 'Max events returned. Default 100.' },
      },
    },
  },
  {
    name: 'list_projects',
    description: 'List all projects tracked in the state database.',
    inputSchema: {
      type: 'object',
      properties: {
        include_archived: { type: 'boolean', description: 'Include archived projects. Defaults to false.' },
      },
    },
  },
  {
    name: 'get_project_state',
    description: 'FULL state dump: every active decision, assumption, open blocker, open next_move, latest snapshot, recent notes, recent lessons. Verbose. Use only when the person needs a complete picture. For quick overviews prefer get_project_dashboard.',
    inputSchema: {
      type: 'object',
      properties: {
        project_slug: { type: 'string' },
        recent_notes_limit: { type: 'number', description: 'How many recent notes to include. Default 20.' },
        recent_lessons_limit: { type: 'number', description: 'How many recent lessons to include. Default 10.' },
      },
      required: ['project_slug'],
    },
  },
  {
    name: 'search_state',
    description: 'Search project-state content by meaning and by exact words. Compares the query with every saved row in scope, not just recent ones, so old records are found; a row holding a rare word from the query (a name, a setting, a code) ranks up. Results sort by score (similarity plus a small word bonus); similarity is closeness of meaning alone. The reply says how many rows each table searched (rows_searched) and whether each was searched in full (search_mode: full, or newest-200 when a table fell back). A decision that a newer one is recorded as replacing comes back with replaced: true and replaced_by, below its replacement: use the replacement. No mark means no recorded replacement, not that it still stands. SCOPE: you must pass project_slug to search within one project, or all_projects=true to explicitly search across every project. Omitting both is an error — this prevents accidental cross-project leakage. Each result row includes project_slug so you can see which project it came from.',
    inputSchema: {
      type: 'object',
      properties: {
        query: { type: 'string' },
        project_slug: { type: 'string', description: 'Limit search to one project.' },
        all_projects: { type: 'boolean', description: 'Explicitly opt into cross-project search. Set true ONLY when the user explicitly asks for cross-project search.' },
        entity_types: {
          type: 'array',
          items: { type: 'string', enum: ['decision', 'assumption', 'blocker', 'next_move', 'plan', 'snapshot', 'note', 'lesson'] },
        },
        limit: { type: 'number', description: 'Max results. Default 10.' },
      },
      required: ['query'],
    },
  },
  {
    name: 'find_by_tags',
    description: 'Exact-tag retrieval across entity types, with fuzzy expansion so "photo" also matches rows tagged "photos" or "photo-upload". SCOPE: you must pass project_slug to search within one project, or all_projects=true to explicitly search across every project. Omitting both is an error. Each result row includes project_slug.',
    inputSchema: {
      type: 'object',
      properties: {
        tags: { type: 'array', items: { type: 'string' } },
        match_mode: { type: 'string', enum: ['any', 'all'], description: 'Default: any.' },
        project_slug: { type: 'string', description: 'Limit to one project.' },
        all_projects: { type: 'boolean', description: 'Explicitly opt into cross-project tag search.' },
        entity_types: {
          type: 'array',
          items: { type: 'string', enum: ['decision', 'assumption', 'blocker', 'next_move', 'plan', 'snapshot', 'note', 'lesson'] },
        },
        limit: { type: 'number', description: 'Default 50.' },
      },
      required: ['tags'],
    },
  },
  {
    name: 'list_tags',
    description: 'List all tags currently used across a project (or all projects), with counts.',
    inputSchema: {
      type: 'object',
      properties: {
        project_slug: { type: 'string' },
      },
    },
  },
  {
    name: 'add_tags',
    description: 'Add tags to an existing row without changing any other content.',
    inputSchema: {
      type: 'object',
      properties: {
        entity_type: { type: 'string', enum: ['decision', 'assumption', 'blocker', 'next_move', 'plan', 'snapshot', 'note', 'lesson'] },
        id: { type: 'string' },
        tags: { type: 'array', items: { type: 'string' } },
      },
      required: ['entity_type', 'id', 'tags'],
    },
  },
  {
    name: 'create_project',
    description: 'Register a new project in the state database. Pass letter_code to set the project\'s display-ID prefix at creation time (otherwise display_id assignment will fail until letter_code is set via SQL — see D-060).',
    inputSchema: {
      type: 'object',
      properties: {
        slug: { type: 'string' },
        name: { type: 'string' },
        description: { type: 'string' },
        repo_url: { type: 'string' },
        deployment_url: { type: 'string', description: 'Live deployment URL (e.g., Vercel production URL). Distinct from repo_url which points to source.' },
        supabase_project_id: { type: 'string' },
        vercel_project_id: { type: 'string' },
        letter_code: { type: 'string', description: 'Single-letter (or 2-3 char) prefix for human-readable display IDs (e.g. "G" → G-001, G-002). Must be unique across projects. Stored as upper-case. Strongly recommended at creation time.' },
      },
      required: ['slug', 'name'],
    },
  },
  {
    name: 'add_note',
    description: 'Low-friction capture. Use for anything worth remembering that does not yet fit a structured entity. Pass optional created_at (ISO 8601) to backdate the note — useful when seeding from old conversations.',
    inputSchema: {
      type: 'object',
      properties: {
        project_slug: { type: 'string' },
        content: { type: 'string' },
        topic: { type: 'string' },
        tags: { type: 'array', items: { type: 'string' } },
        source: { type: 'string' },
        created_at: { type: 'string', description: 'Optional ISO 8601 timestamp override. Use to backdate when seeding historical notes from old chats. Defaults to now() if omitted.' },
        chat_tag: { type: 'string', description: 'Optional DA-MMDD-slug tag of the calling design chat. When passed, the reply carries a board_reminder (addressed to you, the calling chat — never to Charles) if this chat has not written a current design-board line via board_update in the last 45 minutes. Never fails the write.' },
      },
      required: ['project_slug', 'content', 'source'],
    },
  },
  {
    name: 'promote_note',
    description: 'Convert a note into a structured entity. Tags carry over unless overridden.',
    inputSchema: {
      type: 'object',
      properties: {
        note_id: { type: 'string' },
        target_entity: { type: 'string', enum: ['decision', 'assumption', 'blocker', 'next_move', 'lesson'] },
        title: { type: 'string' },
        rationale: { type: 'string' },
        alternatives_considered: { type: 'string' },
        statement: { type: 'string' },
        alternatives: { type: 'string' },
        question: { type: 'string' },
        context: { type: 'string' },
        description: { type: 'string' },
        priority: { type: 'string', enum: ['urgent', 'normal', 'someday'] },
        estimated_effort: { type: 'string', enum: ['small', 'medium', 'large'] },
        situation: { type: 'string' },
        lesson: { type: 'string' },
        applies_to: { type: 'string' },
        severity: { type: 'string', enum: ['minor', 'normal', 'major'] },
        tags: { type: 'array', items: { type: 'string' } },
        source: { type: 'string' },
      },
      required: ['note_id', 'target_entity', 'source'],
    },
  },
  {
    name: 'add_lesson',
    description: 'Record a retrospective observation. Pass optional created_at to backdate when seeding from old chats.',
    inputSchema: {
      type: 'object',
      properties: {
        project_slug: { type: 'string' },
        situation: { type: 'string' },
        lesson: { type: 'string' },
        applies_to: { type: 'string' },
        severity: { type: 'string', enum: ['minor', 'normal', 'major'] },
        tags: { type: 'array', items: { type: 'string' } },
        source: { type: 'string' },
        created_at: { type: 'string', description: 'Optional ISO 8601 timestamp override. Defaults to now().' },
      },
      required: ['project_slug', 'situation', 'lesson', 'source'],
    },
  },
  {
    name: 'log_decision',
    description: 'Record a closed decision with rationale. Immutable once written; to change, use supersede_decision. Always try to supply provenance — a short note on what you consulted to reach this decision (web searches, MCP tool calls, uploaded files, prior decisions). If you can not articulate it, ask the user or leave it empty and the response will warn you to fill it in later. Never fabricate a generic placeholder. Pass optional decided_at to backdate when seeding decisions from old chats.',
    inputSchema: {
      type: 'object',
      properties: {
        project_slug: { type: 'string' },
        title: { type: 'string' },
        rationale: { type: 'string' },
        alternatives_considered: { type: 'string' },
        provenance: { type: 'string', description: 'Show your work: what you consulted (web searches, MCP tools, uploaded files, prior decisions). Strongly preferred; ask the user if unclear; never fabricate.' },
        tags: { type: 'array', items: { type: 'string' } },
        source: { type: 'string' },
        decided_at: { type: 'string', description: 'Optional ISO 8601 timestamp override — use when the decision was actually made on a prior date (seeding from old chats). Defaults to now().' },
        chat_tag: { type: 'string', description: 'Optional DA-MMDD-slug tag of the calling design chat. When passed, the reply carries a board_reminder (addressed to you, the calling chat — never to Charles) if this chat has not written a current design-board line via board_update in the last 45 minutes. Never fails the write.' },
      },
      required: ['project_slug', 'title', 'rationale', 'source'],
    },
  },
  {
    name: 'supersede_decision',
    description: 'Replace an existing decision with a new one. The old decision remains in history. Always try to supply change_reason (why moving from old to new) and provenance (what you consulted). Both are preferred; if unclear, ASK the user rather than fabricating a placeholder. If left empty the response will include warnings you should relay to the user. Pass optional decided_at when seeding a historical supersession.',
    inputSchema: {
      type: 'object',
      properties: {
        old_decision_id: { type: 'string' },
        new_title: { type: 'string' },
        new_rationale: { type: 'string', description: 'Why the new decision is right on its own terms.' },
        new_alternatives_considered: { type: 'string' },
        change_reason: { type: 'string', description: 'Why we are moving from the old decision to this new one. Ask the user if unclear.' },
        provenance: { type: 'string', description: 'Show your work: what you consulted. Ask the user if unclear.' },
        tags: { type: 'array', items: { type: 'string' } },
        source: { type: 'string' },
        decided_at: { type: 'string', description: 'Optional ISO 8601 timestamp override. Defaults to now().' },
      },
      required: ['old_decision_id', 'new_title', 'new_rationale', 'source'],
    },
  },
  {
    name: 'get_decision_chain',
    description: 'Walk the supersession history for a decision. Given any decision ID, returns the full chain: every predecessor decision (walking backward via supersedes pointers) and every successor decision (walking forward by finding decisions that supersede this one). Each transition shows the change_reason, so you can see how thinking evolved. Use when the person asks "how did we land on X," "what was the original decision about X," "why did we change from Y to Z," or anything about decision history.',
    inputSchema: {
      type: 'object',
      properties: {
        decision_id: { type: 'string', description: 'Any decision in the chain — the walker finds both ancestors and descendants.' },
      },
      required: ['decision_id'],
    },
  },
  {
    name: 'update_change_reason',
    description: 'Fill in or amend the change_reason on a superseding decision. Use when change_reason was skipped at supersession time (got a warning about it), when the user later clarifies WHY the transition happened, or when a better articulation of the reason emerges. Only works on decisions that actually supersede another (originals have no transition to explain).',
    inputSchema: {
      type: 'object',
      properties: {
        decision_id: { type: 'string' },
        change_reason: { type: 'string' },
      },
      required: ['decision_id', 'change_reason'],
    },
  },
  {
    name: 'update_provenance',
    description: 'Fill in or amend the provenance on a decision or plan. Use when provenance was skipped at write time, the user clarifies what was consulted, or a better articulation emerges. Works on both decisions and plans — pass entity_type to specify.',
    inputSchema: {
      type: 'object',
      properties: {
        entity_type: { type: 'string', enum: ['decision', 'plan'] },
        entity_id: { type: 'string' },
        provenance: { type: 'string' },
      },
      required: ['entity_type', 'entity_id', 'provenance'],
    },
  },
  {
    name: 'add_assumption',
    description: 'Record an active assumption with alternatives. Pass optional observed_at to backdate.',
    inputSchema: {
      type: 'object',
      properties: {
        project_slug: { type: 'string' },
        statement: { type: 'string' },
        alternatives: { type: 'string' },
        tags: { type: 'array', items: { type: 'string' } },
        source: { type: 'string' },
        observed_at: { type: 'string', description: 'Optional ISO 8601 timestamp override — when the assumption was first observed. Defaults to now().' },
      },
      required: ['project_slug', 'statement', 'source'],
    },
  },
  {
    name: 'update_assumption',
    description: 'Change the status of an assumption to confirmed or invalidated.',
    inputSchema: {
      type: 'object',
      properties: {
        assumption_id: { type: 'string' },
        new_status: { type: 'string', enum: ['confirmed', 'invalidated'] },
        reason: { type: 'string' },
      },
      required: ['assumption_id', 'new_status', 'reason'],
    },
  },
  {
    name: 'add_blocker',
    description: 'Log an open question or external dependency blocking progress. Pass optional raised_at to backdate.',
    inputSchema: {
      type: 'object',
      properties: {
        project_slug: { type: 'string' },
        question: { type: 'string' },
        context: { type: 'string' },
        tags: { type: 'array', items: { type: 'string' } },
        source: { type: 'string' },
        raised_at: { type: 'string', description: 'Optional ISO 8601 timestamp override — when the blocker was first raised. Defaults to now().' },
      },
      required: ['project_slug', 'question', 'source'],
    },
  },
  {
    name: 'resolve_blocker',
    description: 'Mark a blocker as resolved and record the answer.',
    inputSchema: {
      type: 'object',
      properties: {
        blocker_id: { type: 'string' },
        answer: { type: 'string' },
      },
      required: ['blocker_id', 'answer'],
    },
  },
  {
    name: 'add_next_move',
    description: 'Add a concrete next action. Pass optional created_at to backdate.',
    inputSchema: {
      type: 'object',
      properties: {
        project_slug: { type: 'string' },
        description: { type: 'string' },
        priority: { type: 'string', enum: ['urgent', 'normal', 'someday'] },
        estimated_effort: { type: 'string', enum: ['small', 'medium', 'large'] },
        tags: { type: 'array', items: { type: 'string' } },
        source: { type: 'string' },
        created_at: { type: 'string', description: 'Optional ISO 8601 timestamp override. Defaults to now().' },
        chat_tag: { type: 'string', description: 'Optional DA-MMDD-slug tag of the calling design chat. When passed, the reply carries a board_reminder (addressed to you, the calling chat — never to Charles) if this chat has not written a current design-board line via board_update in the last 45 minutes. Never fails the write.' },
      },
      required: ['project_slug', 'description', 'source'],
    },
  },
  {
    name: 'complete_next_move',
    description: 'Mark a next move as completed.',
    inputSchema: {
      type: 'object',
      properties: {
        next_move_id: { type: 'string' },
        completed_by_plan_id: { type: 'string' },
      },
      required: ['next_move_id'],
    },
  },
  {
    name: 'write_plan',
    description: 'Store a build plan document. Always try to supply provenance — what you consulted to produce this plan. Also accepts optional board-facing labels: plain_title, plain_summary, designed_in (free text), and campaign (a campaign slug — see list_campaigns/create_campaign — resolved server-side to campaign_id; an unrecognized slug is a caller error and the write fails naming it, it is never silently dropped). Campaigns are DA-chat authority: DA/planning chats may rename, recategorize, or fork a new campaign out of an existing one freely, at their own discretion — these changes are logged as judgment calls via post_judgment_call, and Charles is never asked to approve a campaign change. Soft enforcement is a hard design requirement here: this call NEVER fails for missing labels — but if the plan is tagged build-brief and lands without a plain_title or a campaign, the response carries an additional label_warning string addressed to the calling chat (never to Charles), instructing it to add its best-shot plain name via update_plan_labels. Pass optional created_at to backdate. When backdating, revision 1 is also backdated to keep history consistent. Also accepts optional design-board links: topic (topic name, resolved/created in the plan\'s project), chat_tag (the DA-MMDD-slug of the design chat), and replaces (id of a plan this one supersedes — that plan is marked replaced_by this one and abandoned). Also accepts optional overnight fields (Build 26): overnight (true/false — Overnight is a TAG, not a status: it marks the brief as one the night runner may build once it is queued; the plan still moves through draft/queued/running as usual), after (list of plan ids — this brief builds only after those plans have landed, meaning status succeeded and not deploy-red; stored as after_plan_ids), and target_repo (owner/repo the build writes to; two builds never run in one repo at once). A self-reference, an unknown id, or a loop in after is refused by the database with a plain-words message, returned as-is.',
    inputSchema: {
      type: 'object',
      properties: {
        project_slug: { type: 'string' },
        title: { type: 'string' },
        content: { type: 'string' },
        provenance: { type: 'string', description: 'Show your work. Strongly preferred.' },
        tags: { type: 'array', items: { type: 'string' } },
        source: { type: 'string' },
        created_at: { type: 'string', description: 'Optional ISO 8601 timestamp override. Defaults to now().' },
        plain_title: { type: 'string', description: 'Plain-English board-facing name for the build, distinct from the technical title. Optional but strongly encouraged on build-brief-tagged plans — see the soft label_warning behavior above.' },
        plain_summary: { type: 'string', description: 'One-sentence plain-English summary of what this plan is, for the board.' },
        campaign: { type: 'string', description: 'Campaign slug to file this plan under (see list_campaigns). Resolved to campaign_id server-side; an unrecognized slug errors rather than being silently dropped. Campaigns are DA-chat authority — fluid, judgment-call territory, never needing Charles\'s approval.' },
        designed_in: { type: 'string', description: 'Free-text pointer to where this plan was designed (e.g. a DA-chat session identifier), for provenance on the board.' },
        topic: { type: 'string', description: 'Optional design-board topic name for this plan (matched case-insensitively within the plan\'s project; created if missing). Stored as topic_id. When the plan is (or becomes) queued, the topic\'s board status is set to briefed.' },
        chat_tag: { type: 'string', description: 'Optional DA-MMDD-slug tag of the design chat this plan came from; stored on the plan (board_link_chat later fills its chat title/url). When passed, the reply carries a board_reminder (addressed to you, the calling chat — never to Charles) if this chat has not written a current design-board line via board_update in the last 45 minutes. Never fails the write.' },
        replaces: { type: 'string', description: 'Optional id of an earlier plan this one replaces. The old plan gets replaced_by = this plan\'s id and status abandoned, and drops off the board\'s draft-brief list.' },
        overnight: { type: 'boolean', description: 'Optional overnight tag (not a status). true marks this brief as one the night runner may build once it is queued; false removes the tag.' },
        after: { type: 'array', items: { type: 'string' }, description: 'Optional list of plan ids this brief must come after: it builds only once each of them has landed (succeeded and not deploy-red). Stored as after_plan_ids. An empty list clears it. Loops, self-reference, and unknown ids are refused in plain words.' },
        target_repo: { type: 'string', description: 'Optional owner/repo this build writes to (e.g. Chooch333/cbrain). Only one build runs per repo at a time. Empty string clears it.' },
      },
      required: ['project_slug', 'title', 'content', 'source'],
    },
  },
  {
    name: 'update_plan_content',
    description: 'Edit a plan\'s content, creating a new revision snapshot. Every time you call this, the plan\'s current_revision increments and a row is added to plan_revisions capturing the new state. Use when the plan has evolved — the user iterated on the approach, refined the scope, or added detail. Do NOT use for status transitions (draft → queued → running → succeeded/failed/blocked/abandoned); use update_plan_status for that. Always try to supply change_reason — a short explanation of why the plan evolved. If unclear, ask the user; the response will warn you if you leave it empty. new_title is optional and defaults to the current title. Also accepts optional board-facing labels — plain_title, plain_summary, designed_in, and campaign (a slug — see list_campaigns/create_campaign) — only the fields you actually pass are changed, everything else keeps its current value; pass an empty string or null for campaign to explicitly clear it, and note an unrecognized campaign slug is a caller error, never silently dropped. Campaigns are DA-chat authority: DA/planning chats may rename, recategorize, or fork a new campaign out of an existing one freely, at their own discretion — logged as judgment calls via post_judgment_call, never needing Charles\'s approval. Soft enforcement is a hard design requirement: this call NEVER fails for missing labels — but if the plan is tagged build-brief and still lacks a plain_title or a campaign after the edit, the response carries an additional label_warning string addressed to the calling chat (never to Charles), instructing it to add its best-shot plain name via update_plan_labels. Also accepts optional design-board links: topic (topic name, resolved/created in the plan\'s project), chat_tag (the DA-MMDD-slug of the design chat), and replaces (id of a plan this one supersedes — that plan is marked replaced_by this one and abandoned). Also accepts optional overnight fields (Build 26) — only the ones you pass are changed: overnight (true/false — Overnight is a TAG, not a status: it marks the brief as one the night runner may build once it is queued; the plan still moves through draft/queued/running as usual), after (list of plan ids — this brief builds only after those plans have landed, meaning status succeeded and not deploy-red; stored as after_plan_ids), and target_repo (owner/repo the build writes to; two builds never run in one repo at once). A self-reference, an unknown id, or a loop in after is refused by the database with a plain-words message, returned as-is.',
    inputSchema: {
      type: 'object',
      properties: {
        plan_id: { type: 'string' },
        new_content: { type: 'string', description: 'The full new content of the plan. This replaces the current content entirely; the previous content is preserved in plan_revisions.' },
        new_title: { type: 'string', description: 'Optional new title. Defaults to the current title if omitted.' },
        change_reason: { type: 'string', description: 'Why the plan was edited. Strongly preferred; ask the user if unclear; never fabricate.' },
        source: { type: 'string', description: 'Who/what made this revision. Defaults to the plan\'s existing source.' },
        plain_title: { type: 'string', description: 'Plain-English board-facing name for the build. Only updated if passed.' },
        plain_summary: { type: 'string', description: 'One-sentence plain-English summary for the board. Only updated if passed.' },
        campaign: { type: 'string', description: 'Campaign slug to file this plan under (see list_campaigns). Only updated if passed; empty string or null clears it. Unrecognized slug errors rather than being silently dropped.' },
        designed_in: { type: 'string', description: 'Free-text pointer to where this plan was designed. Only updated if passed.' },
        topic: { type: 'string', description: 'Optional design-board topic name for this plan (matched case-insensitively within the plan\'s project; created if missing). Stored as topic_id. When the plan is (or becomes) queued, the topic\'s board status is set to briefed.' },
        chat_tag: { type: 'string', description: 'Optional DA-MMDD-slug tag of the design chat this plan came from; stored on the plan (board_link_chat later fills its chat title/url). When passed, the reply carries a board_reminder (addressed to you, the calling chat — never to Charles) if this chat has not written a current design-board line via board_update in the last 45 minutes. Never fails the write.' },
        replaces: { type: 'string', description: 'Optional id of an earlier plan this one replaces. The old plan gets replaced_by = this plan\'s id and status abandoned, and drops off the board\'s draft-brief list.' },
        overnight: { type: 'boolean', description: 'Optional overnight tag (not a status). true marks this brief as one the night runner may build once it is queued; false removes the tag.' },
        after: { type: 'array', items: { type: 'string' }, description: 'Optional list of plan ids this brief must come after: it builds only once each of them has landed (succeeded and not deploy-red). Stored as after_plan_ids. An empty list clears it. Loops, self-reference, and unknown ids are refused in plain words.' },
        target_repo: { type: 'string', description: 'Optional owner/repo this build writes to (e.g. Chooch333/cbrain). Only one build runs per repo at a time. Empty string clears it.' },
      },
      required: ['plan_id', 'new_content'],
    },
  },
  {
    name: 'get_plan_revisions',
    description: 'Walk the revision history of a plan. Returns all revisions ordered newest-first, each with its revision_number, title, change_reason, source, and creation time. By default returns metadata only (no content) to keep responses compact; pass include_content=true to fetch the actual content of every revision. Use when the person asks "how has this plan evolved," "what did version 2 say," "when did we change the plan," or anything about a plan\'s history.',
    inputSchema: {
      type: 'object',
      properties: {
        plan_id: { type: 'string' },
        include_content: { type: 'boolean', description: 'If true, include the full content of every revision in the response. Default false (metadata only).' },
      },
      required: ['plan_id'],
    },
  },
  {
    name: 'update_plan_status',
    description: 'Transition a plan through its lifecycle: draft (initial write) → queued (approved, on the shelf) → running (orchestrator claimed it) → succeeded | failed | blocked | abandoned. failed and blocked are not terminal — a plan may be re-queued after review or after a hard gate clears. Marking a plan succeeded now requires a done_receipt: the Session Log id documenting the close, plus an acceptance entry for every acceptance check, each resolved as either pass (with evidence) or not-checked (with a one-line reason). No build writes handed-off any more; it stays valid only so old receipts still close. This is enforced by a database trigger on plans (BB-2026-09-23-done-receipt) — if the receipt is missing or incomplete, the write is refused and no status change is applied; the refusal is a plain-English error naming exactly which rule failed. This tool does not validate the receipt\'s shape itself; the database is the sole enforcer. When a plan that carries a design-board topic is queued, that topic\'s board status is set to briefed.',
    inputSchema: {
      type: 'object',
      properties: {
        plan_id: { type: 'string' },
        new_status: { type: 'string', enum: ['queued', 'running', 'succeeded', 'failed', 'blocked', 'abandoned'] },
        executor_report: { type: 'string' },
        done_receipt: {
          type: 'object',
          description: 'Required by the database when new_status is "succeeded" (see BB-2026-09-23-done-receipt; not-checked added by BB-2026-11-25-built-means-done). Names the Session Log this build closed with and accounts for every acceptance criterion — passed with evidence, or recorded not-checked with a one-line reason. Passed through to the database as-is; not validated client-side. An incomplete or missing receipt on a succeeded transition is refused by the database trigger with a rule-specific error.',
          properties: {
            session_log: { type: 'string', description: 'Identifier/path of the Session Log entry documenting this build\'s close.' },
            acceptance: {
              type: 'array',
              description: 'One entry per acceptance criterion. Every criterion must be accounted for as pass (with evidence) or not-checked (with a reason). handed-off (with a follow_up_plan) is legacy: no build writes it any more.',
              items: {
                type: 'object',
                properties: {
                  n: { type: 'number', description: 'Criterion number/index.' },
                  criterion: { type: 'string', description: 'Optional text of the criterion being checked.' },
                  result: { type: 'string', enum: ['pass', 'not-checked', 'handed-off'] },
                  evidence: { type: 'string', description: 'What demonstrates the result — file paths, commit SHAs, output. Required when result is "pass".' },
                  reason: { type: 'string', description: 'One-line reason the check could not be run. Required when result is "not-checked": watched by <dot label>; on demand, seen in use; this session lacked <tool or key>; or needs his click: <card name>.' },
                  follow_up_plan: { type: 'string', description: 'Legacy: the plan this criterion was carried into, when result is "handed-off". No build writes handed-off any more.' },
                },
                required: ['n', 'result'],
              },
            },
            disclosures: {
              type: 'array',
              items: { type: 'string' },
              description: 'Optional free-text disclosures relevant to closing this plan.',
            },
          },
          required: ['session_log', 'acceptance'],
        },
      },
      required: ['plan_id', 'new_status'],
    },
  },
  {
    name: 'get_plan',
    description: 'Retrieve a specific plan by id, or the most recent plan for a project.',
    inputSchema: {
      type: 'object',
      properties: {
        plan_id: { type: 'string' },
        project_slug: { type: 'string' },
      },
    },
  },
  {
    name: 'list_plans',
    description: 'List all plans for a project, ordered newest-first. Returns plan metadata (title, status, timestamps) without content by default; pass include_content=true for full bodies.',
    inputSchema: {
      type: 'object',
      properties: {
        project_slug: { type: 'string' },
        include_content: { type: 'boolean', description: 'Include the full content of every plan. Default false.' },
      },
      required: ['project_slug'],
    },
  },
  {
    name: 'update_plan_labels',
    description: 'Rename and/or recategorize a plan\'s board-facing labels: plain_title, plain_summary, campaign, and designed_in. This is both the rename tool and the recategorize tool — only the fields you actually pass are updated, everything else keeps its current value. campaign is a campaign slug (see list_campaigns/create_campaign), resolved server-side to campaign_id; pass an empty string or null to clear the plan\'s current campaign, and note an unrecognized slug is a caller error, never silently dropped. This is the tool the soft label_warning on write_plan/update_plan_content points the calling chat back to. Campaigns are DA-chat authority: DA/planning chats may rename or recategorize a plan into a different (or newly forked) campaign freely, at their own discretion — these changes are logged as judgment calls via post_judgment_call, and Charles is never asked to approve a campaign change. Also accepts optional design-board links: topic (topic name, resolved/created in the plan\'s project), chat_tag (the DA-MMDD-slug of the design chat), and replaces (id of a plan this one supersedes — that plan is marked replaced_by this one and abandoned). Also accepts optional overnight fields (Build 26) — only the ones you pass are changed: overnight (true/false — Overnight is a TAG, not a status: it marks the brief as one the night runner may build once it is queued; the plan still moves through draft/queued/running as usual), after (list of plan ids — this brief builds only after those plans have landed, meaning status succeeded and not deploy-red; stored as after_plan_ids), and target_repo (owner/repo the build writes to; two builds never run in one repo at once). A self-reference, an unknown id, or a loop in after is refused by the database with a plain-words message, returned as-is.',
    inputSchema: {
      type: 'object',
      properties: {
        plan_id: { type: 'string' },
        plain_title: { type: 'string' },
        plain_summary: { type: 'string' },
        campaign: { type: 'string', description: 'Campaign slug to file this plan under. Pass an empty string or null to clear the current campaign.' },
        designed_in: { type: 'string' },
        topic: { type: 'string', description: 'Optional design-board topic name for this plan (matched case-insensitively within the plan\'s project; created if missing). Stored as topic_id. When the plan is (or becomes) queued, the topic\'s board status is set to briefed.' },
        chat_tag: { type: 'string', description: 'Optional DA-MMDD-slug tag of the design chat this plan came from; stored on the plan (board_link_chat later fills its chat title/url).' },
        replaces: { type: 'string', description: 'Optional id of an earlier plan this one replaces. The old plan gets replaced_by = this plan\'s id and status abandoned, and drops off the board\'s draft-brief list.' },
        overnight: { type: 'boolean', description: 'Optional overnight tag (not a status). true marks this brief as one the night runner may build once it is queued; false removes the tag.' },
        after: { type: 'array', items: { type: 'string' }, description: 'Optional list of plan ids this brief must come after: it builds only once each of them has landed (succeeded and not deploy-red). Stored as after_plan_ids. An empty list clears it. Loops, self-reference, and unknown ids are refused in plain words.' },
        target_repo: { type: 'string', description: 'Optional owner/repo this build writes to (e.g. Chooch333/cbrain). Only one build runs per repo at a time. Empty string clears it.' },
      },
      required: ['plan_id'],
    },
  },
  {
    name: 'review_plan',
    description: 'Record a design review on a completed plan: sets reviewed_at (now), reviewed_by, and optional review_notes. Valid ONLY when the plan\'s current status is succeeded — for any other status this returns a clear error and does NOT set the review fields.',
    inputSchema: {
      type: 'object',
      properties: {
        plan_id: { type: 'string' },
        reviewed_by: { type: 'string' },
        review_notes: { type: 'string' },
      },
      required: ['plan_id', 'reviewed_by'],
    },
  },
  {
    name: 'list_campaigns',
    description: 'List all campaigns (id, slug, title, purpose, layer, sort_order, status), ordered by sort_order then title. Campaigns are board-facing groupings for plans. Campaigns are DA-chat authority: DA/planning chats may create, rename, recategorize, or fork a new campaign out of an existing one freely, at their own discretion — these changes are logged as judgment calls via post_judgment_call, and Charles is never asked to approve a campaign change.',
    inputSchema: {
      type: 'object',
      properties: {},
    },
  },
  {
    name: 'create_campaign',
    description: 'Create a new campaign — a board-facing grouping for plans. Campaigns are DA-chat authority: DA/planning chats may create, rename, recategorize, or fork a new campaign out of an existing one freely, at their own discretion — these changes are logged as judgment calls via post_judgment_call, and Charles is never asked to approve a campaign change. Errors clearly if slug already exists — use update_campaign to change the existing campaign instead of retrying create.',
    inputSchema: {
      type: 'object',
      properties: {
        slug: { type: 'string' },
        title: { type: 'string' },
        purpose: { type: 'string' },
        layer: { type: 'string', description: 'Platform layer this campaign belongs to (e.g. Intake, Understanding, Operations, Expression) — optional, used for Build Map lane badges.' },
        sort_order: { type: 'number', description: 'Board ordering; lower sorts first. Defaults to 100 if omitted.' },
      },
      required: ['slug', 'title'],
    },
  },
  {
    name: 'update_campaign',
    description: 'Update an existing campaign\'s slug, title, purpose, sort_order, or status (active/done/parked). Identify the campaign with slug or id; only the fields you actually pass are changed. Campaigns are DA-chat authority: DA/planning chats may rename, recategorize, or fork a new campaign out of an existing one freely, at their own discretion — these changes are logged as judgment calls via post_judgment_call, and Charles is never asked to approve a campaign change.',
    inputSchema: {
      type: 'object',
      properties: {
        slug: { type: 'string', description: 'Current slug identifying the campaign. Provide this or id.' },
        id: { type: 'string', description: 'Campaign uuid. Provide this or slug.' },
        new_slug: { type: 'string' },
        title: { type: 'string' },
        purpose: { type: 'string' },
        layer: { type: 'string', description: 'Platform layer this campaign belongs to (e.g. Intake, Understanding, Operations, Expression) — optional, used for Build Map lane badges.' },
        sort_order: { type: 'number' },
        status: { type: 'string', enum: ['active', 'done', 'parked'] },
      },
    },
  },
  {
    name: 'write_status_snapshot',
    description: 'Write a brief narrative summary of where the project is right now. Pass optional observed_at to describe a prior moment when seeding from old chats.',
    inputSchema: {
      type: 'object',
      properties: {
        project_slug: { type: 'string' },
        narrative: { type: 'string' },
        tags: { type: 'array', items: { type: 'string' } },
        source: { type: 'string' },
        observed_at: { type: 'string', description: 'Optional ISO 8601 timestamp override — when the narrative describes (not when you wrote it). Defaults to now().' },
        chat_tag: { type: 'string', description: 'Optional DA-MMDD-slug tag of the calling design chat. When passed, the reply carries a board_reminder (addressed to you, the calling chat — never to Charles) if this chat has not written a current design-board line via board_update in the last 45 minutes. Never fails the write.' },
      },
      required: ['project_slug', 'narrative', 'source'],
    },
  },
  {
    name: 'post_judgment_call',
    description: 'Post a disclosure to the build-to-Charles Q-channel: something a build chat wants Charles to see that is neither a blocking question nor a clean "done, nothing to flag" close — a judgment call made on its own authority, a loose end, an FYI. Returns a prefixed display_id (e.g. CBR-J-003) to hand to Charles, who can carry it into a design-assist chat for optional, non-blocking review. Always bound to the originating build brief via plan_id. Distinct from the blocking-question Q-channel (open/answered/discussing/resolved) — disclosures are born already non-blocking (status noted) and never gate a build or a DA session start. Also accepts optional plain_summary (one plain-English sentence for Charles) and action_needed (needs-charles / needs-design-check / fyi). Soft enforcement, never a rejection: action_needed defaults to "fyi" if omitted or unrecognized, and if plain_summary is omitted the response carries an additional warning string addressed to the calling chat (never to Charles) asking it to supply its own best-shot plain sentence next time. A campaign-related disclosure (a DA/planning chat renaming, recategorizing, or forking a campaign) is exactly the kind of thing this tool exists for — campaigns are DA-chat authority and Charles is never asked to approve the change itself, only informed of it here if the chat judges it worth a note.',
    inputSchema: {
      type: 'object',
      properties: {
        project_slug: { type: 'string' },
        plan_id: { type: 'string', description: 'The build brief (plan) this disclosure belongs to. Required — every disclosure is bound to the brief that produced it.' },
        title: { type: 'string' },
        context: { type: 'string', description: 'The what/why/what-it-touched, in plain English.' },
        tags: { type: 'array', items: { type: 'string' }, description: '"judgment-call" is always added automatically; pass additional tags here.' },
        asked_by: { type: 'string', description: 'Optional identifier for the posting build chat/session.' },
        plain_summary: { type: 'string', description: 'One-sentence plain-English summary of this disclosure, for Charles. Optional but encouraged — omitting it never rejects the call, just triggers a soft warning in the response.' },
        action_needed: { type: 'string', enum: ['needs-charles', 'needs-design-check', 'fyi'], description: 'What kind of attention this disclosure needs. Defaults to "fyi" if omitted or unrecognized — never rejected for a missing value.' },
      },
      required: ['project_slug', 'plan_id', 'title', 'context'],
    },
  },
  {
    name: 'list_judgment_calls',
    description: 'List disclosures posted to the build-to-Charles Q-channel for a project — the "Calls to review" inbox. Defaults to status=noted (the unreviewed, actionable inbox); pass status="all" to see the full disclosure history including already-disposed items. Never includes blocking questions (origin build/charles-directed) — use this only for the build-judgment disclosure channel.',
    inputSchema: {
      type: 'object',
      properties: {
        project_slug: { type: 'string' },
        status: { type: 'string', description: 'Filter by status: "noted" (default — the review inbox), "reviewed-agree", "reviewed-corrected", or "all".' },
      },
      required: ['project_slug'],
    },
  },
  {
    name: 'list_questions',
    description: 'List BLOCKING questions from the build-to-Charles Q-channel — the questions lane (origin build/charles-directed), whose statuses run open → answered/discussing → resolved. Defaults to the active queue (open + discussing); pass status="all" for the full history, or an exact status to filter. project_slug is OPTIONAL here, unlike the other list tools: omit it to read the blocking queue across every project in one call, and every row comes back labeled with its own project_slug. NEVER returns disclosures (origin build-judgment) — those are a separate, born-non-blocking channel with its own reader, list_judgment_calls; use that tool, not this one, for the "Calls to review" inbox.',
    inputSchema: {
      type: 'object',
      properties: {
        project_slug: { type: 'string', description: 'Optional — omit to query across all projects.' },
        status: { type: 'string', description: 'Filter by status: omit for open+discussing (default, the active queue), or pass open/answered/discussing/resolved/all.' },
      },
    },
  },
  {
    name: 'dispose_judgment_call',
    description: 'Mark a disclosure reviewed: reviewed-agree (a DA chat looked, concurs, nothing more to do) or reviewed-corrected (a DA chat disagreed and logged a correcting Decision — linked_decision is required in that case, mirroring the resolve-needs-decision rule on blocking questions). Appends a message to the disclosure\'s thread recording what the reviewer did. Operates only on build-judgment-origin rows.',
    inputSchema: {
      type: 'object',
      properties: {
        display_id: { type: 'string', description: 'The disclosure\'s display_id, e.g. CBR-J-003. Globally unique — always cite in full.' },
        disposition: { type: 'string', enum: ['reviewed-agree', 'reviewed-corrected'] },
        linked_decision: { type: 'string', description: 'Required when disposition is reviewed-corrected. The id of the correcting Decision.' },
        resolved_decision_project: { type: 'string', description: 'Project slug the linked decision lives on, if different from the disclosure\'s own project.' },
        message: { type: 'string', description: 'What the reviewer found/decided — appended to the disclosure\'s message thread.' },
        author: { type: 'string', description: 'Who is reviewing. Defaults to "da".' },
      },
      required: ['display_id', 'disposition', 'message'],
    },
  },
  {
    name: 'file_punch_item',
    description: 'File a new Inspector/Repairer punch-list item — a concrete, evidence-backed change proposal against doctrine, a map, a label, or a ledger (or "other"). This is the entry point for the Inspector→Repairer punch-list workflow: every item starts in status \'open\' and gets a global, auto-assigned display_id (e.g. PL-001) from a database trigger on punch_items — never pass display_id yourself, and never expect it to be scoped per-project (punch_items has no project_id; it is a deliberately global list). Required: kind (one of doctrine/map/label/ledger/other), change_summary (what should change and why, in plain terms), and tier (\'auto\' — safe for the Repairer to apply on its own authority — or \'needs-brief\' — requires a build brief first). Optional: target_repo/target_path/target_section to pin down exactly what this item touches, draft_text (a drafted replacement if you already have one), evidence (an array of supporting strings — quotes, links, reasoning), and adv_id (an advisor/session identifier this item traces back to). plain_summary is optional but encouraged — a one-sentence plain-English gloss for anyone scanning the punch list; omitting it never blocks the call, but the response carries a warning asking you to add one next time (same soft-enforcement pattern as post_judgment_call). This call ALWAYS writes a first inspector note automatically: right after the item is created, a punch_item_notes row is inserted with author \'inspector\' and body set to your change_summary text, so every item\'s note thread starts with the reasoning that filed it. Returns the created item (including its assigned display_id) and that first note.',
    inputSchema: {
      type: 'object',
      properties: {
        kind: { type: 'string', enum: ['doctrine', 'map', 'label', 'ledger', 'other'] },
        change_summary: { type: 'string', description: 'What should change and why, in plain terms. Also becomes the body of the automatic first inspector note.' },
        tier: { type: 'string', enum: ['auto', 'needs-brief'], description: '"auto" = safe for the Repairer to apply on its own authority. "needs-brief" = requires a build brief before it can be applied.' },
        target_repo: { type: 'string' },
        target_path: { type: 'string' },
        target_section: { type: 'string' },
        draft_text: { type: 'string', description: 'A drafted replacement for the target, if you already have one.' },
        evidence: { type: 'array', items: { type: 'string' }, description: 'Supporting strings — quotes, links, reasoning — backing this item.' },
        adv_id: { type: 'string', description: 'Advisor/session identifier this item traces back to.' },
        plain_summary: { type: 'string', description: 'One-sentence plain-English summary of this item. Optional but encouraged — omitting it never rejects the call, just triggers a soft warning in the response.' },
      },
      required: ['kind', 'change_summary', 'tier'],
    },
  },
  {
    name: 'list_punch_items',
    description: 'List punch-list items (as created by file_punch_item), ordered oldest-first by created_at — the working queue for Inspector/Repairer review. All filters are optional and are ANDed together when given: status (an array of status strings — pass e.g. ["open"] or ["open","needs-brief"] to restrict to those; omit to see every status), tier (a single value, "auto" or "needs-brief"), and kind (a single value, one of doctrine/map/label/ledger/other). Pass include_notes=true to also fetch each returned item\'s full punch_item_notes thread (ordered oldest-first) and attach it as a notes array on that item — useful for reviewing an item\'s full history in one call. Defaults to include_notes=false to keep the default listing compact. Returns the array of matching items, each carrying a notes array only when include_notes was true. Note: punch_items has no project_id — this is a global list across the whole punch-list workflow, not scoped per project.',
    inputSchema: {
      type: 'object',
      properties: {
        status: {
          type: 'array',
          items: { type: 'string', enum: ['open', 'applied', 'verified', 'held', 'needs-brief', 'refused', 'failed', 'regressed'] },
          description: 'Restrict to rows whose status is in this list. Omit to include every status.',
        },
        tier: { type: 'string', enum: ['auto', 'needs-brief'] },
        kind: { type: 'string', enum: ['doctrine', 'map', 'label', 'ledger', 'other'] },
        include_notes: { type: 'boolean', description: 'If true, attach each item\'s full punch_item_notes thread (oldest-first) as a notes array. Default false.' },
      },
    },
  },
  {
    name: 'add_punch_note',
    description: 'Append one note to a punch item\'s thread (punch_item_notes) without changing its status. Use this for commentary, questions, or progress updates that are not themselves a status transition; use set_punch_status instead when the note should also move the item\'s status (that call writes its own structured note as part of the transition). item accepts EITHER the item\'s display_id (e.g. "PL-003") OR its raw uuid — if the value does not look like a uuid it is resolved as a display_id; a value that resolves to neither returns a clear error rather than a raw database error, and nothing is written. author must be one of the notes author enum (inspector/repairer/da/charles) and body is the note text — both required. Returns the newly created note plus the parent item\'s current status, so the caller can confirm at a glance where the item stands. Note: punch_item_notes is strictly append-only — a database trigger blocks any UPDATE or DELETE on this table, so notes written here (through this tool or any other) can never be edited or removed.',
    inputSchema: {
      type: 'object',
      properties: {
        item: { type: 'string', description: 'The punch item\'s display_id (e.g. "PL-003") or raw uuid. A non-uuid value is resolved as a display_id.' },
        author: { type: 'string', enum: ['inspector', 'repairer', 'da', 'charles'] },
        body: { type: 'string' },
      },
      required: ['item', 'author', 'body'],
    },
  },
  {
    name: 'set_punch_status',
    description: 'Transition a punch item\'s status and record why, in one call. item accepts EITHER the item\'s display_id (e.g. "PL-003") OR its raw uuid, resolved the same way as add_punch_note; an item that cannot be resolved returns a clear error and nothing is written. new_status must be one of the punch_items status enum (open/applied/verified/held/needs-brief/refused/failed/regressed). author (inspector/repairer/da/charles) and note (plain-English reasoning for this transition) are both required. Role enforcement (decision A-077 / Amendment 1, BB-2026-09-21-inspector-repairer): only author "repairer" may set new_status to applied/held/failed/needs-brief, and only author "inspector" may set new_status to verified/regressed/open — refused is allowed from either author; a mismatched author is rejected before anything else is checked or written. Two further hard rules are checked BEFORE anything is written: (1) applied_commit is REQUIRED when new_status is "applied" — if it is missing or empty, the call is rejected and nothing is written; pass the commit SHA (or equivalent) that applied the change. (2) Verifying is further restricted: new_status "verified" is rejected if the most recent note on this item recording an "applied" transition (a note whose body starts with the literal prefix "Status → applied") was itself written by the SAME author as this call (i.e. the author who applied an item cannot also be the one who verifies it) — if this check fails, a clear error is returned and nothing is written. When neither rule blocks the call: a structured note is written (author = your author, body = "Status → " + new_status + ". " + your note text — this fixed prefix is exactly what the verified-rule scans for on future calls, so it is always written this way, never customized), and then the item is updated — status = new_status, updated_at = now(), plus applied_commit when new_status is "applied", plus closed_at = now() when new_status is "verified" or "refused" (the two terminal statuses this tool recognizes; "failed" is deliberately NOT treated as terminal since a failed item may be retried by the Repairer). Returns the updated item and the new note.',
    inputSchema: {
      type: 'object',
      properties: {
        item: { type: 'string', description: 'The punch item\'s display_id (e.g. "PL-003") or raw uuid. A non-uuid value is resolved as a display_id.' },
        new_status: { type: 'string', enum: ['open', 'applied', 'verified', 'held', 'needs-brief', 'refused', 'failed', 'regressed'] },
        author: { type: 'string', enum: ['inspector', 'repairer', 'da', 'charles'] },
        note: { type: 'string', description: 'Plain-English reasoning for this status transition. Always required.' },
        applied_commit: { type: 'string', description: 'Required (and must be non-empty) when new_status is "applied". Ignored/optional for every other new_status.' },
      },
      required: ['item', 'new_status', 'author', 'note'],
    },
  },
  {
    name: 'board_update',
    description: 'Write this design chat\'s current line on the design board (the shelf design board). Call this every turn or every couple of turns while designing — not just at the end — passing your chat_tag (the DA-MMDD-slug tag of this chat, e.g. DA-1004-shelf-board). Finds the topic by name (case-insensitive) within the project, or creates it. Your previous current line for that topic is marked replaced and the new line becomes current, so each chat has exactly one live line per topic. The line is AI inference: your own one-sentence read of where the design stands right now — not a quote and not a decision. Optional topic fields: today (what is being worked on today), decided (ONLY decisions Charles himself has made — never your own inferences or recommendations), open_question (the main thing still open), status (design | parked | briefed). Only the fields you pass are changed. Returns the topic, including its display_id (e.g. C-T-001), plus the new current line.',
    inputSchema: {
      type: 'object',
      properties: {
        project_slug: { type: 'string' },
        topic: { type: 'string', description: 'Topic name. Matched case-insensitively within the project; created if it does not exist.' },
        chat_tag: { type: 'string', description: 'This chat\'s DA-MMDD-slug tag. Identifies whose line this is.' },
        line: { type: 'string', description: 'One-sentence AI-inferred read of where this topic stands in this chat right now.' },
        today: { type: 'string', description: 'Optional: what is being worked on in this topic today.' },
        decided: { type: 'string', description: 'Optional: ONLY what Charles himself has decided. Never your own inference or recommendation.' },
        open_question: { type: 'string', description: 'Optional: the main open question on this topic.' },
        status: { type: 'string', enum: ['design', 'parked', 'briefed'], description: 'Optional topic status.' },
      },
      required: ['project_slug', 'topic', 'chat_tag', 'line'],
    },
  },
  {
    name: 'board_link_chat',
    description: 'Attach a chat\'s title and URL to everything on the design board written under its chat_tag: fills chat_title and chat_url on every design_topic_lines row and every plan carrying that chat_tag. Use once the chat\'s title/URL are known. Returns how many lines and plans were updated.',
    inputSchema: {
      type: 'object',
      properties: {
        chat_tag: { type: 'string', description: 'The DA-MMDD-slug tag to link.' },
        chat_title: { type: 'string' },
        chat_url: { type: 'string' },
      },
      required: ['chat_tag', 'chat_title', 'chat_url'],
    },
  },
  {
    name: 'list_board',
    description: 'Read the design board: every design topic (optionally for one project) with its current lines (one live line per chat), plus the draft build briefs waiting on the shelf (plans in status draft whose title starts with "BB-" or that are tagged build-brief, and that have not been replaced by a newer plan). project_slug is optional — omit it to read the board across all projects; every row carries its project_slug. Each draft brief also carries overnight (the overnight tag — a tag, not a status) and overnight_position (its place in the overnight line, or null; the line only holds queued briefs, so drafts are usually null).',
    inputSchema: {
      type: 'object',
      properties: {
        project_slug: { type: 'string', description: 'Optional — omit to read the board across all projects.' },
      },
    },
  },
  {
    name: 'set_overnight',
    description: 'Turn the overnight tag on or off for one plan (Build 26). Overnight is a TAG, not a status: it marks a build brief as one the night runner may build once it is queued — the plan keeps its normal status. Returns the plan id, plain_title, status, overnight, after, target_repo, and — when overnight is true — its row in the overnight line (position, ready, waiting_on), or null with a note if it is not queued yet.',
    inputSchema: {
      type: 'object',
      properties: {
        plan_id: { type: 'string' },
        overnight: { type: 'boolean', description: 'true to tag the plan overnight, false to remove the tag.' },
      },
      required: ['plan_id', 'overnight'],
    },
  },
  {
    name: 'overnight_line',
    description: 'Read the overnight line (Build 26): every queued build brief tagged overnight, in the order the night runner will take them. Each row has plan_id, plain_title, target_repo, queued_at, position, ready, and waiting_on (plain names of what it is still waiting for — plans in its after list that have not landed, or another build running in the same repo). A plan with after links builds only after those plans have landed (succeeded and not deploy-red). Also returns last_night: every night_log entry for the most recent night, with each plan\'s plain_title, oldest first.',
    inputSchema: {
      type: 'object',
      properties: {},
    },
  },
  {
    name: 'night_log',
    description: 'Record what happened to one plan during an overnight run (Build 26). Writes one night_runs row. The night is worked out in Indianapolis time from started_at (or now if omitted): the local date, except that anything before 12:00 noon counts as the previous night. result is one of built, skipped, stuck, deploy-red, interrupted — a deploy-red result means the plan has NOT landed, so briefs that come after it keep waiting. result night-start (Build 27.1) is the runner\'s every-night "I started" marker: plan_id is left out, and line says how many briefs were on the line — written even when none are queued, so a quiet night still shows life. line is one plain sentence, 120 characters or fewer. Returns the inserted row.',
    inputSchema: {
      type: 'object',
      properties: {
        plan_id: { type: 'string', description: 'The plan this row is about. Required for every result except night-start, which has no plan.' },
        result: { type: 'string', enum: ['built', 'skipped', 'stuck', 'deploy-red', 'interrupted', 'night-start'] },
        line: { type: 'string', description: 'One plain sentence about what happened, 120 characters or fewer.' },
        started_at: { type: 'string', description: 'Optional ISO 8601 time the run started. Also decides which night the row belongs to.' },
        ended_at: { type: 'string', description: 'Optional ISO 8601 time the run ended.' },
      },
      required: ['result', 'line'],
    },
  },
  {
    name: 'checkin',
    description: 'Report where this chat thread stands, for the Next steps list on cbrain\'s Dev tab (Build 44). Call at the end of every turn of a with-Charles chat that can be left mid-way (rule: Chooch333/agent-library references/thread-checkin.md). Upserts one row per thread_key. If next_step and waiting_on are the same as last time, nothing changes — the list keeps the old line and its date (never write "still waiting" or "no change"). Otherwise the line moves, moved_at is bumped and a history row is kept. A done or dropped thread is reopened automatically when a chat checks in on it (source chat, the default: Charles picked that chat back up); a job check-in (source job) never reopens one. next_step and plain_name must be plain words: anything with ids or codes like TH-004 or BB-2026-… is refused with "Write this without ids like TH-004 — say what it is." A check-in waiting on you (Charles) whose next_step says "click Done", "nothing is left", "nothing left", "when you\'ve seen this" or "glance at" is refused with "Nothing here waits on Charles — close the card, or say what he must choose." (Build 78: a card waiting on Charles is a real ask, written as a closed choice.)',
    inputSchema: {
      type: 'object',
      properties: {
        thread_key: { type: 'string', description: 'This chat\'s tag if it has one (DA-MMDD-slug), else "<kind>:<slug>", e.g. "tech-review:prism-room". Same key every turn.' },
        kind: { type: 'string', enum: ['design-assist', 'build-chat', 'tech-discovery', 'tech-review', 'speed-run', 'block-chat', 'game-maker', 'plan-review', 'folder-chat', 'job', 'chat'] },
        project_label: { type: 'string', description: 'Deprecated and ignored: a check-in never sets a project. Charles sets it on cbrain\'s Dev tab, and the Chief Engineer with set_card_project. Accepted so older chats do not error.' },
        plain_name: { type: 'string', description: 'The build: this chat\'s or job\'s own name for the work it is doing, 3-6 plain words. It is the card\'s title; other chats do not need to match it.' },
        context: { type: 'object', description: 'Optional checked status: {stand: one sentence, done/left/watch: [{text, checked: bool}] (8 lines max across all three; checked only if you read the evidence this run), recommend: one sentence, verdict: open | looks-done | stale-reason}. Plain words only. Identical context writes nothing.', properties: { stand: { type: 'string' }, done: { type: 'array', items: { type: 'object', properties: { text: { type: 'string' }, checked: { type: 'boolean' } } } }, left: { type: 'array', items: { type: 'object', properties: { text: { type: 'string' }, checked: { type: 'boolean' } } } }, watch: { type: 'array', items: { type: 'object', properties: { text: { type: 'string' }, checked: { type: 'boolean' } } } }, recommend: { type: 'string' }, verdict: { type: 'string', enum: ['open', 'looks-done', 'stale-reason'] } } },
        checked_at: { type: 'string', description: 'Optional ISO time the context was checked. Never moves the card.' },
        chats: { type: 'array', items: { type: 'object', properties: { label: { type: 'string' }, url: { type: 'string' }, role: { type: 'string', enum: ['designed-in', 'last-worked-in', 'build-session', 'other'] } }, required: ['label', 'url'] }, description: 'Optional chat links. Merged by url; entries are never dropped. chat_url is also added here as last-worked-in.' },
        next_step: { type: 'string', description: 'One or two sentences Charles can act on cold: what is next and, if he owes something, exactly what. No ids, tags, build codes or file names.' },
        waiting_on: { type: 'string', enum: ['you', 'claude', 'a-build', 'nobody'], description: '"you" means Charles.' },
        links: { type: 'array', items: { type: 'object', properties: { label: { type: 'string' }, url: { type: 'string' } }, required: ['label', 'url'] }, description: 'Optional: artifacts or pages worth opening.' },
        chat_url: { type: 'string', description: 'Optional: this chat\'s URL.' },
        source: { type: 'string', enum: ['chat', 'job', 'sweep'], description: 'Optional, default chat. Jobs (night runner, builds, repairers) pass job. sweep is retired.' },
        reopen: { type: 'boolean', description: 'Optional: true to reopen a done/dropped thread.' },
      },
      required: ['thread_key', 'kind', 'plain_name', 'next_step', 'waiting_on'],
    },
  },
  {
    name: 'close_thread',
    description: 'Close a thread on the Next steps list (Build 44). Call when your skill\'s stated finish happens (e.g. report filed, brief on the shelf). Sets status done (or dropped with status: "dropped") and records closed_how in plain words.',
    inputSchema: {
      type: 'object',
      properties: {
        thread_key: { type: 'string' },
        closed_how: { type: 'string', description: 'How it finished, in words, e.g. "report filed", "brief on the shelf", "Charles: done".' },
        status: { type: 'string', enum: ['done', 'dropped'], description: 'Optional, default done.' },
      },
      required: ['thread_key', 'closed_how'],
    },
  },
  {
    name: 'list_open_threads',
    description: 'Read the Next steps list (Build 44): every open card across all Claude projects, oldest opened first, with plain_name (the build, the card\'s title), project (set by Charles on the Dev tab, or by the Chief Engineer with set_card_project), campaign (Charles\'s alone; no tool writes it), kind, next_step, waiting_on, links, chat_url, chats, context (checked status), checked_at, opened_at and moved_at. include_closed: true also returns done and dropped threads. waiting_on: only cards waiting on that party. view "short": about a quarter of the size, for finding a card: next_step cut at 200 characters (next_step_cut: true when cut), each chat\'s label, no links or checked lines; a closed card shows its status. Open the full card with thread_keys before acting on, quoting or closing it. thread_keys: those cards in full, open or closed, plus not_found; the other options are set aside. A reply that used one of view, kind, moved_since or thread_keys says so in view and filters; a reply with no view is the full list.',
    inputSchema: {
      type: 'object',
      properties: {
        include_closed: { type: 'boolean' },
        waiting_on: { type: 'string', enum: ['you', 'claude', 'a-build', 'nobody'] },
        view: { type: 'string', enum: ['short', 'full'], description: 'Optional. short to find a card; full is the default.' },
        kind: { type: 'string', enum: ['design-assist', 'build-chat', 'tech-discovery', 'tech-review', 'speed-run', 'block-chat', 'game-maker', 'plan-review', 'folder-chat', 'job', 'chat'], description: 'Optional: only cards of this kind.' },
        moved_since: { type: 'string', description: 'Optional: only cards moved on or after this date or ISO date-time (a bare date is midnight UTC).' },
        thread_keys: { type: 'array', items: { type: 'string' }, description: 'Optional: up to 50 card keys to open in full, whatever their status.' },
      },
    },
  },
  {
    name: 'set_card_project',
    description: 'Set one Next steps card\'s project and nothing else: the card\'s words, date and history stay as they are. For the Chief Engineer, who sorts cards into projects (rule and project list: Chooch333/agent-library references/stack-work-moves.md, section 5). The name is not checked against a list here, so write it exactly as the list has it. A card already in a different project is refused, naming that project, unless replace_reason says what about the work changed: an existing project may be Charles\'s own choice. The reason is returned, not stored. An unknown card is refused; the same project again writes nothing. Returns previous and project.',
    inputSchema: {
      type: 'object',
      properties: {
        thread_key: { type: 'string', description: 'The card\'s key, from list_open_threads.' },
        project: { type: 'string', description: 'The project\'s name, exactly as the project list has it.' },
        replace_reason: { type: 'string', description: 'Only when the card already has a different project: what about the work changed.' },
      },
      required: ['thread_key', 'project'],
    },
  },
] as const;
