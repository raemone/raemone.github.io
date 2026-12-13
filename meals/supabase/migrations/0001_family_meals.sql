-- Family meal rotation: schema and access rules.
--
-- Nothing here is readable without signing in. Every table has row level
-- security, and every policy requires the caller to be a signed-in member of
-- the family (public.members). Parents can change everything; kids can read,
-- suggest meals, vote and rate. Accounts are only ever created by the
-- `family` edge function (service role), and a trigger on auth.users refuses
-- any other sign-up.

-- ---------- members
create table public.members (
  id uuid primary key default gen_random_uuid(),
  user_id uuid unique references auth.users (id) on delete set null,
  name text not null check (length(name) between 1 and 40),
  role text not null check (role in ('parent', 'kid')),
  login text not null unique check (login = lower(login)),
  emoji text not null default '🙂' check (length(emoji) <= 16),
  -- Set by the edge function for the few seconds it takes to create the
  -- account; the sign-up trigger only lets an account through while it is set.
  invite_until timestamptz,
  created_at timestamptz not null default now()
);

-- Helpers used by every policy. SECURITY DEFINER so they can read members
-- without recursing into its own policies.
create function public.my_member_id() returns uuid
language sql stable security definer set search_path = '' as $$
  select id from public.members where user_id = auth.uid()
$$;

create function public.is_member() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.members where user_id = auth.uid())
$$;

create function public.is_parent() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.members where user_id = auth.uid() and role = 'parent')
$$;

revoke execute on function public.my_member_id(), public.is_member(), public.is_parent() from public, anon;
grant execute on function public.my_member_id(), public.is_member(), public.is_parent() to authenticated;

-- Refuse every sign-up except the one the edge function has just opened.
create function public.only_invited_signups() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (
    select 1 from public.members
    where login = lower(new.email) and user_id is null and invite_until > now()
  ) then
    raise exception 'Sign-ups are closed';
  end if;
  return new;
end;
$$;
revoke execute on function public.only_invited_signups() from public, anon, authenticated;
grant execute on function public.only_invited_signups() to supabase_auth_admin;

create trigger only_invited_signups
  before insert on auth.users
  for each row execute function public.only_invited_signups();

-- ---------- recipes
create table public.recipes (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(name) between 1 and 200),
  source text not null default 'home',
  url text not null default '' check (url = '' or url ~* '^https?://'),
  category text not null default 'pasta',
  tags text[] not null default '{}',
  notes text not null default '',
  -- People the ingredient list is written for, and how many nights the dish
  -- lasts (leftovers cover the following days).
  servings smallint not null default 4 check (servings between 1 and 30),
  nights smallint not null default 1 check (nights between 1 and 3),
  ingredients jsonb not null default '[]' check (jsonb_typeof(ingredients) = 'array'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------- ratings: one row per person per meal
create table public.cooks (
  id uuid primary key default gen_random_uuid(),
  recipe_id uuid not null references public.recipes (id) on delete cascade,
  date date not null,
  rating smallint check (rating between 1 and 5),
  note text not null default '' check (length(note) <= 500),
  member_id uuid references public.members (id) on delete set null,
  created_at timestamptz not null default now(),
  unique (recipe_id, date, member_id)
);

-- ---------- the plan: one row per day
create table public.plan (
  day date primary key,
  recipe_id uuid references public.recipes (id) on delete set null,
  out boolean not null default false,
  cooked boolean not null default false,
  servings smallint check (servings between 1 and 30), -- null: the household size
  nights smallint not null default 1 check (nights between 1 and 3),
  updated_at timestamptz not null default now()
);

-- ---------- shopping list state per week (Monday)
create table public.shopping (
  week date primary key,
  checked jsonb not null default '{}',
  extras jsonb not null default '[]'
);

-- ---------- settings (pantry staples)
create table public.settings (
  key text primary key,
  value jsonb not null
);

-- ---------- suggestions and votes, per week (Monday)
create table public.suggestions (
  id uuid primary key default gen_random_uuid(),
  week date not null,
  recipe_id uuid references public.recipes (id) on delete cascade,
  idea text check (length(idea) between 1 and 120),
  note text not null default '' check (length(note) <= 200),
  member_id uuid references public.members (id) on delete cascade,
  created_at timestamptz not null default now(),
  check (recipe_id is not null or idea is not null)
);
create unique index suggestions_one_per_recipe on public.suggestions (week, recipe_id) where recipe_id is not null;

create table public.votes (
  suggestion_id uuid not null references public.suggestions (id) on delete cascade,
  member_id uuid not null references public.members (id) on delete cascade,
  primary key (suggestion_id, member_id)
);

-- ---------- privileges: nothing for anonymous visitors
revoke all on public.members, public.recipes, public.cooks, public.plan, public.shopping,
  public.settings, public.suggestions, public.votes from anon;

alter table public.members enable row level security;
alter table public.recipes enable row level security;
alter table public.cooks enable row level security;
alter table public.plan enable row level security;
alter table public.shopping enable row level security;
alter table public.settings enable row level security;
alter table public.suggestions enable row level security;
alter table public.votes enable row level security;

-- members: everyone in the family sees the family; each person may change
-- only their own emoji. Adding and removing people goes through the edge function.
revoke insert, update, delete on public.members from authenticated;
grant update (emoji) on public.members to authenticated;
create policy members_read on public.members for select to authenticated using (public.is_member());
create policy members_own_emoji on public.members for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- parents run the kitchen: recipes, plan, shopping, settings
create policy recipes_read on public.recipes for select to authenticated using (public.is_member());
create policy recipes_write on public.recipes for all to authenticated using (public.is_parent()) with check (public.is_parent());

create policy plan_read on public.plan for select to authenticated using (public.is_member());
create policy plan_write on public.plan for all to authenticated using (public.is_parent()) with check (public.is_parent());

create policy shopping_read on public.shopping for select to authenticated using (public.is_member());
create policy shopping_write on public.shopping for all to authenticated using (public.is_parent()) with check (public.is_parent());

create policy settings_read on public.settings for select to authenticated using (public.is_member());
create policy settings_write on public.settings for all to authenticated using (public.is_parent()) with check (public.is_parent());

-- ratings: everyone rates for themselves; parents can manage all of them
create policy cooks_read on public.cooks for select to authenticated using (public.is_member());
create policy cooks_insert on public.cooks for insert to authenticated
  with check (public.is_parent() or (public.is_member() and member_id = public.my_member_id()));
create policy cooks_update on public.cooks for update to authenticated
  using (public.is_parent() or member_id = public.my_member_id())
  with check (public.is_parent() or member_id = public.my_member_id());
create policy cooks_delete on public.cooks for delete to authenticated
  using (public.is_parent() or member_id = public.my_member_id());

-- suggestions: everyone suggests as themselves; you can withdraw your own,
-- parents can clear any
create policy suggestions_read on public.suggestions for select to authenticated using (public.is_member());
create policy suggestions_insert on public.suggestions for insert to authenticated
  with check (public.is_member() and member_id = public.my_member_id());
create policy suggestions_delete on public.suggestions for delete to authenticated
  using (public.is_parent() or member_id = public.my_member_id());

-- votes: one per person per suggestion, only your own
create policy votes_read on public.votes for select to authenticated using (public.is_member());
create policy votes_insert on public.votes for insert to authenticated
  with check (public.is_member() and member_id = public.my_member_id());
create policy votes_delete on public.votes for delete to authenticated
  using (member_id = public.my_member_id());

-- Foreign-key indexes
create index cooks_recipe on public.cooks (recipe_id);
create index cooks_member on public.cooks (member_id);
create index plan_recipe on public.plan (recipe_id);
create index suggestions_recipe on public.suggestions (recipe_id);
create index suggestions_member on public.suggestions (member_id);
create index votes_member on public.votes (member_id);
