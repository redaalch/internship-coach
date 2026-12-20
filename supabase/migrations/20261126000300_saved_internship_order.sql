create table public.saved_internship_order (
  owner_id uuid primary key references auth.users(id) on delete cascade,
  role_ids uuid[] not null default '{}'
);

alter table public.saved_internship_order enable row level security;
revoke all on public.saved_internship_order from public, anon, authenticated;
grant select, insert, update on public.saved_internship_order to authenticated;

create policy "Owners manage their application order" on public.saved_internship_order
  for all to authenticated using ((select auth.uid()) = owner_id)
  with check ((select auth.uid()) = owner_id);
