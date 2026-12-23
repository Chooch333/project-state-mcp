-- BB-2026-12-22-search-every-record: search_state compares a question with every saved
-- row, not the newest 200 of each kind. Called once per table by lib/search.ts.
-- Applied to Supabase ujditldbqdiqigazkcak as migration search_rank.
--
-- Closeness is computed for every row in scope inside a materialized CTE and sorted
-- afterwards. Never sort the table itself by "embedding <=> ...": the hnsw indexes are
-- approximate, stop at 40 candidates and apply the project filter afterwards, so matches
-- would vanish silently. rows_searched is the real count of that CTE.
--
-- One word index per table. The expression here and the one in search_rank must stay
-- identical, or the index is not used and the search turns slow.
create index if not exists decisions_words_idx on public.decisions
  using gin (to_tsvector('english'::regconfig, coalesce(title, '') || ' ' || coalesce(rationale, '') || ' ' || coalesce(alternatives_considered, '')));
create index if not exists assumptions_words_idx on public.assumptions
  using gin (to_tsvector('english'::regconfig, coalesce(statement, '') || ' ' || coalesce(alternatives, '')));
create index if not exists blockers_words_idx on public.blockers
  using gin (to_tsvector('english'::regconfig, coalesce(question, '') || ' ' || coalesce(context, '') || ' ' || coalesce(answer, '')));
create index if not exists next_moves_words_idx on public.next_moves
  using gin (to_tsvector('english'::regconfig, coalesce(description, '')));
create index if not exists plans_words_idx on public.plans
  using gin (to_tsvector('english'::regconfig, coalesce(title, '') || ' ' || coalesce(plain_title, '') || ' ' || coalesce(plain_summary, '') || ' ' || coalesce(content, '')));
create index if not exists status_snapshots_words_idx on public.status_snapshots
  using gin (to_tsvector('english'::regconfig, coalesce(narrative, '')));
create index if not exists notes_words_idx on public.notes
  using gin (to_tsvector('english'::regconfig, coalesce(topic, '') || ' ' || coalesce(content, '')));
create index if not exists lessons_words_idx on public.lessons
  using gin (to_tsvector('english'::regconfig, coalesce(situation, '') || ' ' || coalesce(lesson, '') || ' ' || coalesce(applies_to, '')));

-- Returns the p_limit closest rows and the p_limit best word matches of one table.
--   similarity    1 - cosine distance; null when there is no query vector or no fingerprint
--   word_score    sum over the question's words found in the row; a word found in one row
--                 only is worth about 1, a word found everywhere about 0. Small tables are
--                 weighed as if they held 1,000 rows, so scores compare across tables.
--   rows_searched rows compared. Always at least one result row; id is null when none match.
create or replace function public.search_rank(
  p_table text,
  p_query vector(1536),
  p_words text,
  p_project uuid,
  p_limit int
)
returns table (id uuid, similarity double precision, word_score double precision, rows_searched bigint)
language plpgsql
stable
security invoker
set search_path = public, pg_temp
as $function$
declare
  v_text text;
begin
  -- The fixed list: p_table only ever picks one of these.
  v_text := case p_table
    when 'decisions' then
      $e$to_tsvector('english'::regconfig, coalesce(t.title, '') || ' ' || coalesce(t.rationale, '') || ' ' || coalesce(t.alternatives_considered, ''))$e$
    when 'assumptions' then
      $e$to_tsvector('english'::regconfig, coalesce(t.statement, '') || ' ' || coalesce(t.alternatives, ''))$e$
    when 'blockers' then
      $e$to_tsvector('english'::regconfig, coalesce(t.question, '') || ' ' || coalesce(t.context, '') || ' ' || coalesce(t.answer, ''))$e$
    when 'next_moves' then
      $e$to_tsvector('english'::regconfig, coalesce(t.description, ''))$e$
    when 'plans' then
      $e$to_tsvector('english'::regconfig, coalesce(t.title, '') || ' ' || coalesce(t.plain_title, '') || ' ' || coalesce(t.plain_summary, '') || ' ' || coalesce(t.content, ''))$e$
    when 'status_snapshots' then
      $e$to_tsvector('english'::regconfig, coalesce(t.narrative, ''))$e$
    when 'notes' then
      $e$to_tsvector('english'::regconfig, coalesce(t.topic, '') || ' ' || coalesce(t.content, ''))$e$
    when 'lessons' then
      $e$to_tsvector('english'::regconfig, coalesce(t.situation, '') || ' ' || coalesce(t.lesson, '') || ' ' || coalesce(t.applies_to, ''))$e$
  end;
  if v_text is null then
    raise exception 'search_rank: unknown table %', p_table;
  end if;

  return query execute format($q$
    with scope as materialized (
      select t.id, 1 - (t.embedding <=> $1) as similarity
      from public.%1$I t
      where $3 is null or t.project_id = $3
    ),
    searched as (select count(*) as n from scope),
    table_size as (select count(*)::float8 as n from public.%1$I),
    terms as materialized (
      select distinct w.q
      from (
        select phraseto_tsquery('english'::regconfig, s.word) as q
        from regexp_split_to_table(left(coalesce($2, ''), 2000), '\s+') as s(word)
      ) w
      where numnode(w.q) > 0
      limit 40
    ),
    hits as materialized (
      select terms.q, t.id
      from terms
      join public.%1$I t on %2$s @@ terms.q
    ),
    weights as (
      select h.q, power(ln(1 + z.n / count(*)) / ln(1 + greatest(z.n, 1000)), 3) as weight
      from hits h cross join table_size z
      group by h.q, z.n
    ),
    words as (
      select h.id, sum(w.weight) as word_score
      from hits h join weights w on w.q = h.q
      group by h.id
    ),
    candidates as (
      (select s.id from scope s where s.similarity is not null
        order by s.similarity desc, s.id limit $4)
      union
      (select s.id from scope s join words w on w.id = s.id
        order by w.word_score desc, s.id limit $4)
    )
    select r.id, r.similarity, r.word_score, searched.n
    from searched
    left join (
      select c.id, s.similarity::float8 as similarity, coalesce(w.word_score, 0)::float8 as word_score
      from candidates c
      join scope s on s.id = c.id
      left join words w on w.id = c.id
    ) r on true
  $q$, p_table, v_text)
  using p_query, p_words, p_project, greatest(1, least(coalesce(p_limit, 100), 400));
end;
$function$;

-- Only the Project State server (service_role) may call it.
revoke all on function public.search_rank(text, vector, text, uuid, int) from public, anon, authenticated;
grant execute on function public.search_rank(text, vector, text, uuid, int) to service_role;

notify pgrst, 'reload schema';
