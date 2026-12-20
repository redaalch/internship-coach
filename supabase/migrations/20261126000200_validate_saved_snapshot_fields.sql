create function public.saved_internship_text_fields(item jsonb, fields text[])
returns boolean
language sql
immutable
set search_path = ''
return not exists (
  select from unnest(fields) as field(name)
  where jsonb_typeof(item->field.name) is distinct from 'string'
);

create or replace function public.saved_internship_snapshot_shape(posting jsonb, evidence jsonb, decision jsonb)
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
    or not public.saved_internship_text_fields(posting, array['role','employer','deadline','start','end','work','eligibility'])
    or (posting ? 'url' and (jsonb_typeof(posting->'url') <> 'string' or posting->>'url' !~ '^https?://'))
    or jsonb_typeof(posting->'requirements') is distinct from 'array'
    or jsonb_typeof(posting->'dateConflicts') is distinct from 'array'
    or jsonb_typeof(evidence) <> 'array' then
    return false;
  end if;

  if exists (select from jsonb_array_elements(posting->'dateConflicts')
    where value not in ('"deadline"'::jsonb, '"start"'::jsonb, '"end"'::jsonb)) then
    return false;
  end if;

  for item in select value from jsonb_array_elements(posting->'requirements') loop
    if jsonb_typeof(item) <> 'object' or item - array['wording','priority'] <> '{}'::jsonb
      or not public.saved_internship_text_fields(item, array['wording','priority'])
      or item->>'priority' not in ('Required','Preferred','Unclear') then
      return false;
    end if;
  end loop;

  for item in select value from jsonb_array_elements(evidence) loop
    if jsonb_typeof(item) <> 'object'
      or item - array['wording','priority','status','evidence','explanation','question'] <> '{}'::jsonb
      or not public.saved_internship_text_fields(item, array['wording','priority','status','explanation'])
      or (item ? 'question' and jsonb_typeof(item->'question') <> 'string')
      or item->>'priority' not in ('Required','Preferred','Unclear')
      or item->>'status' not in ('supported','clarify','missing')
      or jsonb_typeof(item->'evidence') is distinct from 'array' then
      return false;
    end if;
    for passage in select value from jsonb_array_elements(item->'evidence') loop
      if jsonb_typeof(passage) <> 'object' or passage - array['wording','section','source'] <> '{}'::jsonb
        or not public.saved_internship_text_fields(passage, array['wording','section','source'])
        or passage->>'source' not in ('Your work','Team or teammate contribution','Attribution unclear','Listed skill',
          'Education or certification','Learning context') then
        return false;
      end if;
    end loop;
  end loop;

  return decision is null or (
    jsonb_typeof(decision) = 'object' and decision - array['action','reason','question'] = '{}'::jsonb
    and public.saved_internship_text_fields(decision, array['action','reason','question'])
    and decision->>'action' in ('Prepare application','Ask the employer','Set aside','Decide later')
  );
end;
$$;

-- Recheck existing rows when the predicate changes.
alter table public.saved_internships add constraint saved_internships_validated_fields
  check (public.saved_internship_snapshot_shape(posting, evidence, decision));
alter table public.saved_internships drop constraint saved_internships_check;
