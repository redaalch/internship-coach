create function public.saved_internship_snapshot_shape(posting jsonb, evidence jsonb, decision jsonb)
returns boolean
language plpgsql
immutable
set search_path = ''
as $$
declare
  item jsonb;
  passage jsonb;
begin
  if jsonb_typeof(posting) <> 'object'
    or posting - array['role','employer','deadline','start','end','work','eligibility','requirements','dateConflicts','url'] <> '{}'::jsonb
    or jsonb_typeof(posting->'requirements') is distinct from 'array'
    or jsonb_typeof(evidence) <> 'array' then
    return false;
  end if;

  for item in select value from jsonb_array_elements(posting->'requirements') loop
    if jsonb_typeof(item) <> 'object' or item - array['wording','priority'] <> '{}'::jsonb then
      return false;
    end if;
  end loop;

  for item in select value from jsonb_array_elements(evidence) loop
    if jsonb_typeof(item) <> 'object'
      or item - array['wording','priority','status','evidence','explanation','question'] <> '{}'::jsonb
      or jsonb_typeof(item->'evidence') is distinct from 'array' then
      return false;
    end if;
    for passage in select value from jsonb_array_elements(item->'evidence') loop
      if jsonb_typeof(passage) <> 'object'
        or passage - array['wording','section','source'] <> '{}'::jsonb then
        return false;
      end if;
    end loop;
  end loop;

  return decision is null or (jsonb_typeof(decision) = 'object'
    and decision - array['action','reason','question'] = '{}'::jsonb);
end;
$$;

create table public.saved_internships (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  role_key text not null check (role_key ~ '^[a-f0-9]{64}$'),
  posting jsonb not null,
  evidence jsonb not null,
  decision jsonb,
  revision integer not null default 1 check (revision > 0),
  last_request_id uuid not null,
  updated_at timestamptz not null default now(),
  unique (owner_id, role_key),
  check (public.saved_internship_snapshot_shape(posting, evidence, decision)),
  check (octet_length(posting::text) + octet_length(evidence::text) + coalesce(octet_length(decision::text), 0) <= 1000000)
);

create index saved_internships_owner_updated on public.saved_internships (owner_id, updated_at desc, id);

alter table public.saved_internships enable row level security;
revoke all on public.saved_internships from public, anon, authenticated;
grant select, insert, update on public.saved_internships to authenticated;

create policy "Owners read saved internships" on public.saved_internships
  for select to authenticated using ((select auth.uid()) = owner_id);
create policy "Owners create saved internships" on public.saved_internships
  for insert to authenticated with check ((select auth.uid()) = owner_id);
create policy "Owners update saved internships" on public.saved_internships
  for update to authenticated using ((select auth.uid()) = owner_id)
  with check ((select auth.uid()) = owner_id);
