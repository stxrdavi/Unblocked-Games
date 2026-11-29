-- Validate exact current Arcade usernames, including messages sent by guests.
-- Keep the existing send RPC, moderation and rate limiting unchanged.
create or replace function public.arcade_validate_global_mentions(message text)
returns void language plpgsql stable security definer set search_path = '' as $$
declare
  tagged_name text;
begin
  for tagged_name in
    select distinct lower(matches[1])
    from regexp_matches(message, '(?<![[:alnum:]_.@-])@([a-z0-9_.-]+)', 'gi') as matches
  loop
    if not exists (
      select 1 from auth.users u
      left join public.arcade_profiles p on p.user_id = u.id
      where u.email ~ '^[a-z0-9_.-]{3,24}@arcade[.]invalid$'
        and lower(coalesce(p.username, split_part(u.email, '@', 1))) = tagged_name
    ) then
      raise exception 'L''utente @% non esiste. Controlla il nome prima di inviare.', tagged_name;
    end if;
  end loop;
end;
$$;
revoke all on function public.arcade_validate_global_mentions(text) from public;
grant execute on function public.arcade_validate_global_mentions(text) to anon, authenticated;

create or replace function public.arcade_check_global_mentions()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform public.arcade_validate_global_mentions(new.body);
  return new;
end;
$$;
revoke all on function public.arcade_check_global_mentions() from public, anon, authenticated;
drop trigger if exists arcade_global_mentions_check on public.arcade_global_messages;
create trigger arcade_global_mentions_check
  before insert or update of body on public.arcade_global_messages
  for each row execute function public.arcade_check_global_mentions();
notify pgrst, 'reload schema';
