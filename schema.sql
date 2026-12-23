create table public.items (
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  id uuid not null,
  type text not null,
  data jsonb not null default '{}',
  updated_at timestamptz not null,
  deleted boolean not null default false,
  server_at timestamptz not null default now(),
  primary key (user_id, id)
);
alter table public.items enable row level security;
create policy "own rows" on public.items for all to authenticated
  using (auth.uid() = user_id) with check (auth.uid() = user_id);
grant select, insert, update on public.items to authenticated;

-- latest edit wins; server_at tells devices what changed
create function public.items_guard() returns trigger language plpgsql as $$
begin
  if tg_op = 'UPDATE' and new.updated_at < old.updated_at then return null; end if;
  new.server_at := clock_timestamp();
  return new;
end $$;
create trigger items_guard before insert or update on public.items
  for each row execute function public.items_guard();
create index on public.items (user_id, server_at);
