-- Public aggregates only; raw activity and message bodies remain private.
create or replace function public.arcade_leaderboards()
returns jsonb
language sql stable security definer
set search_path = ''
set statement_timeout = '8s'
as $$
  with members as (
    select u.id, coalesce(p.username, split_part(u.email, '@', 1)) as username
    from auth.users u
    left join public.arcade_profiles p on p.user_id = u.id
    where u.email ~ '^[a-z0-9_.-]{3,24}@arcade[.]invalid$'
      and (u.banned_until is null or u.banned_until <= now())
  ), player_time as (
    select m.username, count(*)::bigint * 30 as seconds
    from public.arcade_play_ticks t join members m on m.id = t.user_id
    group by m.id, m.username
    order by seconds desc, m.username limit 50
  ), game_time as (
    select t.game, count(*)::bigint * 30 as seconds,
           count(distinct t.user_id)::bigint as players
    from public.arcade_play_ticks t join members m on m.id = t.user_id
    group by t.game order by seconds desc, t.game limit 50
  ), chat_counts as (
    select m.username, false as is_guest, count(*)::bigint as messages
    from public.arcade_global_messages g join members m on m.id = g.actor
    where not g.is_guest group by m.id, m.username
    union all
    select 'Ospite ' || upper(right(g.actor::text, 5)), true, count(*)::bigint
    from public.arcade_global_messages g where g.is_guest group by g.actor
  ), chat_top as (
    select * from chat_counts order by messages desc, username, is_guest limit 50
  )
  select jsonb_build_object(
    'players', coalesce((select jsonb_agg(to_jsonb(p) order by p.seconds desc, p.username) from player_time p), '[]'::jsonb),
    'games', coalesce((select jsonb_agg(to_jsonb(g) order by g.seconds desc, g.game) from game_time g), '[]'::jsonb),
    'chat', coalesce((select jsonb_agg(to_jsonb(c) order by c.messages desc, c.username, c.is_guest) from chat_top c), '[]'::jsonb)
  );
$$;
revoke all on function public.arcade_leaderboards() from public;
grant execute on function public.arcade_leaderboards() to anon, authenticated;
notify pgrst, 'reload schema';
