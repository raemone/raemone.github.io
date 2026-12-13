-- Fixes from the Supabase security and performance advisors.
--
-- 1. The policy helpers lived in `public`, so any signed-in user could call
--    them through the API (/rest/v1/rpc/...). They now live in `private`,
--    which the API does not expose. Policies still call them.
-- 2. Policies wrap function calls in (select ...), so Postgres works them out
--    once per query instead of once per row.
-- 3. Parents' write policies were `for all`, which overlapped the read
--    policies on SELECT. They are now split into insert, update and delete.

create schema if not exists private;
revoke all on schema private from public, anon;
grant usage on schema private to authenticated;

alter function public.my_member_id() set schema private;
alter function public.is_member() set schema private;
alter function public.is_parent() set schema private;
alter function public.only_invited_signups() set schema private;
grant usage on schema private to supabase_auth_admin;

-- members
drop policy members_read on public.members;
drop policy members_own_emoji on public.members;
create policy members_read on public.members for select to authenticated using ((select private.is_member()));
create policy members_own_emoji on public.members for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- parents run the kitchen: recipes, plan, shopping, settings
do $$
declare t text;
begin
  foreach t in array array['recipes', 'plan', 'shopping', 'settings'] loop
    execute format('drop policy %I on public.%I', t || '_read', t);
    execute format('drop policy %I on public.%I', t || '_write', t);
    execute format('create policy %I on public.%I for select to authenticated using ((select private.is_member()))', t || '_read', t);
    execute format('create policy %I on public.%I for insert to authenticated with check ((select private.is_parent()))', t || '_insert', t);
    execute format('create policy %I on public.%I for update to authenticated using ((select private.is_parent())) with check ((select private.is_parent()))', t || '_update', t);
    execute format('create policy %I on public.%I for delete to authenticated using ((select private.is_parent()))', t || '_delete', t);
  end loop;
end $$;

-- ratings
drop policy cooks_read on public.cooks;
drop policy cooks_insert on public.cooks;
drop policy cooks_update on public.cooks;
drop policy cooks_delete on public.cooks;
create policy cooks_read on public.cooks for select to authenticated using ((select private.is_member()));
create policy cooks_insert on public.cooks for insert to authenticated
  with check ((select private.is_parent()) or ((select private.is_member()) and member_id = (select private.my_member_id())));
create policy cooks_update on public.cooks for update to authenticated
  using ((select private.is_parent()) or member_id = (select private.my_member_id()))
  with check ((select private.is_parent()) or member_id = (select private.my_member_id()));
create policy cooks_delete on public.cooks for delete to authenticated
  using ((select private.is_parent()) or member_id = (select private.my_member_id()));

-- suggestions
drop policy suggestions_read on public.suggestions;
drop policy suggestions_insert on public.suggestions;
drop policy suggestions_delete on public.suggestions;
create policy suggestions_read on public.suggestions for select to authenticated using ((select private.is_member()));
create policy suggestions_insert on public.suggestions for insert to authenticated
  with check ((select private.is_member()) and member_id = (select private.my_member_id()));
create policy suggestions_delete on public.suggestions for delete to authenticated
  using ((select private.is_parent()) or member_id = (select private.my_member_id()));

-- votes
drop policy votes_read on public.votes;
drop policy votes_insert on public.votes;
drop policy votes_delete on public.votes;
create policy votes_read on public.votes for select to authenticated using ((select private.is_member()));
create policy votes_insert on public.votes for insert to authenticated
  with check ((select private.is_member()) and member_id = (select private.my_member_id()));
create policy votes_delete on public.votes for delete to authenticated
  using (member_id = (select private.my_member_id()));
