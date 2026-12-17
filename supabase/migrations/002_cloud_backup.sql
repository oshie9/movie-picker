-- Cloud backup of each phone's data (log incl. reviews, profile, settings) and recovery codes.
-- Owned by the sync module (src/modules/sync). Applied by scripts/supabase-setup.js.

-- One snapshot per account. `data` is { v, savedAt, kv: { "<kv key>": "<raw json string>" } },
-- so new fields on log entries (reviews, viewings...) are backed up without a schema change.
create table public.backups (
  user_id uuid primary key default auth.uid() references public.profiles on delete cascade,
  data jsonb not null,
  -- Profile photo as base64 JPEG; sent only when the photo changes.
  photo text,
  photo_name text,
  updated_at timestamptz not null default now()
);

-- Only a hash of each code is stored. The phone keeps the code itself.
create table public.recovery_codes (
  user_id uuid primary key references public.profiles on delete cascade,
  code_hash text not null unique,
  created_at timestamptz not null default now()
);

alter table public.backups enable row level security;
alter table public.recovery_codes enable row level security;

create policy "manage own backup" on public.backups for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
-- recovery_codes has no policies: only the functions below touch it.

create function public.hash_recovery_code(code text) returns text
language sql immutable set search_path = public as $$
  select encode(sha256(convert_to(upper(regexp_replace(code, '[^A-Za-z0-9]', '', 'g')), 'UTF8')), 'hex');
$$;

-- Makes (or replaces) this account's recovery code and returns it once, as XXXX-XXXX-XXXX.
create function public.create_recovery_code() returns text
language plpgsql security definer set search_path = public as $$
declare
  raw text := upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8) || substr(replace(gen_random_uuid()::text, '-', ''), 1, 8));
  code text;
begin
  if auth.uid() is null or not exists (select 1 from profiles where id = auth.uid()) then
    raise exception 'Set up your account first';
  end if;
  -- 16 hex characters from two random UUIDs (64 bits).
  code := substr(raw, 1, 4) || '-' || substr(raw, 5, 4) || '-' || substr(raw, 9, 4) || '-' || substr(raw, 13, 4);
  insert into recovery_codes (user_id, code_hash) values (auth.uid(), hash_recovery_code(code))
    on conflict (user_id) do update set code_hash = excluded.code_hash, created_at = now();
  return code;
end;
$$;

-- Moves an old account (found by its recovery code) onto the caller's new account:
-- name, friend code, friends, backup and the code itself. Returns the backup to restore.
create function public.recover_account(code text) returns public.backups
language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  old_id uuid;
  old profiles;
  saved backups;
begin
  if me is null then
    raise exception 'Not signed in';
  end if;
  select user_id into old_id from recovery_codes where code_hash = hash_recovery_code(code);
  if old_id is null then
    raise exception 'That code doesn''t match a backup. Check it and try again.';
  end if;
  if old_id = me then
    select * into saved from backups where user_id = me;
    return saved;
  end if;

  select * into old from profiles where id = old_id;
  -- Free the old friend code, then give it (and the name) to the new account.
  update profiles set friend_code = upper(substr(md5(gen_random_uuid()::text), 1, 6)) where id = old_id;
  insert into profiles (id, name, friend_code) values (me, old.name, old.friend_code)
    on conflict (id) do update set name = excluded.name, friend_code = excluded.friend_code;

  insert into friendships (user_id, friend_id)
    select me, friend_id from friendships where user_id = old_id and friend_id <> me
    on conflict do nothing;
  insert into friendships (user_id, friend_id)
    select user_id, me from friendships where friend_id = old_id and user_id <> me
    on conflict do nothing;

  delete from backups where user_id = me;
  update backups set user_id = me where user_id = old_id;
  delete from recovery_codes where user_id = me;
  update recovery_codes set user_id = me where user_id = old_id;

  -- The old account is unreachable (its sign-in lived on the lost phone); drop its data.
  delete from profiles where id = old_id;

  select * into saved from backups where user_id = me;
  return saved;
end;
$$;

revoke execute on function public.create_recovery_code() from public, anon;
revoke execute on function public.recover_account(text) from public, anon;
grant execute on function public.create_recovery_code() to authenticated;
grant execute on function public.recover_account(text) to authenticated;
