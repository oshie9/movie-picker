-- Accounts, friends, synced film logs and party mode.
-- Applied automatically by scripts/supabase-setup.js from the publish workflow.

-- ---------------------------------------------------------------------------
-- Profiles and friends
-- ---------------------------------------------------------------------------

create table public.profiles (
  id uuid primary key references auth.users on delete cascade,
  name text not null check (char_length(name) between 1 and 40),
  friend_code text not null unique
    default upper(substr(md5(gen_random_uuid()::text), 1, 6)),
  created_at timestamptz not null default now()
);

create table public.friendships (
  user_id uuid not null references public.profiles on delete cascade,
  friend_id uuid not null references public.profiles on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, friend_id),
  check (user_id <> friend_id)
);

-- ---------------------------------------------------------------------------
-- Film logs (a copy of each phone's log, so friends and parties can read it)
-- ---------------------------------------------------------------------------

create table public.log_entries (
  user_id uuid not null default auth.uid() references public.profiles on delete cascade,
  imdb_id text not null,
  title text not null,
  year text,
  poster text,
  backdrop text,
  genres text[] not null default '{}',
  runtime_minutes int,
  status text not null check (status in ('watched', 'watchlist')),
  rating numeric(2, 1) check (rating between 0.5 and 5),
  favorite boolean not null default false,
  updated_at timestamptz not null default now(),
  primary key (user_id, imdb_id)
);

-- ---------------------------------------------------------------------------
-- Parties
-- ---------------------------------------------------------------------------

create table public.parties (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  host_id uuid not null default auth.uid() references public.profiles on delete cascade,
  status text not null default 'lobby' check (status in ('lobby', 'swiping', 'done')),
  -- 'unseen': nobody has seen it. 'custom': only ticked members' history counts.
  mode text not null default 'unseen' check (mode in ('unseen', 'custom')),
  winner_imdb_id text,
  created_at timestamptz not null default now()
);

create table public.party_members (
  party_id uuid not null references public.parties on delete cascade,
  user_id uuid not null default auth.uid() references public.profiles on delete cascade,
  counts_history boolean not null default true,
  finished boolean not null default false,
  joined_at timestamptz not null default now(),
  primary key (party_id, user_id)
);

create table public.party_films (
  party_id uuid not null references public.parties on delete cascade,
  imdb_id text not null,
  position int not null,
  title text not null,
  year text,
  poster text,
  backdrop text,
  genres text[] not null default '{}',
  runtime_minutes int,
  reason text,
  primary key (party_id, imdb_id)
);

create table public.party_votes (
  party_id uuid not null references public.parties on delete cascade,
  user_id uuid not null default auth.uid() references public.profiles on delete cascade,
  imdb_id text not null,
  liked boolean not null,
  created_at timestamptz not null default now(),
  primary key (party_id, user_id, imdb_id)
);

-- ---------------------------------------------------------------------------
-- Helpers (security definer so policies can use them without recursion)
-- ---------------------------------------------------------------------------

create function public.is_friend(other uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from friendships where user_id = auth.uid() and friend_id = other);
$$;

create function public.is_party_member(pid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from party_members where party_id = pid and user_id = auth.uid());
$$;

create function public.is_party_host(pid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from parties where id = pid and host_id = auth.uid());
$$;

create function public.shares_party(other uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from party_members a
    join party_members b on a.party_id = b.party_id
    where a.user_id = auth.uid() and b.user_id = other
  );
$$;

-- ---------------------------------------------------------------------------
-- Actions
-- ---------------------------------------------------------------------------

create function public.add_friend(code text) returns public.profiles
language plpgsql security definer set search_path = public as $$
declare
  friend profiles;
begin
  select * into friend from profiles where friend_code = upper(trim(code));
  if friend.id is null then
    raise exception 'No one has that friend code';
  end if;
  if friend.id = auth.uid() then
    raise exception 'That is your own friend code';
  end if;
  insert into friendships (user_id, friend_id) values (auth.uid(), friend.id), (friend.id, auth.uid())
    on conflict do nothing;
  return friend;
end;
$$;

create function public.remove_friend(friend uuid) returns void
language sql security definer set search_path = public as $$
  delete from friendships
  where (user_id = auth.uid() and friend_id = friend) or (user_id = friend and friend_id = auth.uid());
$$;

create function public.create_party() returns public.parties
language plpgsql security definer set search_path = public as $$
declare
  alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  new_code text;
  party parties;
begin
  if not exists (select 1 from profiles where id = auth.uid()) then
    raise exception 'Set your name first';
  end if;
  loop
    new_code := '';
    for i in 1..4 loop
      new_code := new_code || substr(alphabet, 1 + floor(random() * length(alphabet))::int, 1);
    end loop;
    exit when not exists (select 1 from parties where code = new_code and status <> 'done');
  end loop;
  -- Old finished parties may share the code; free it.
  update parties set code = code || '-' || substr(id::text, 1, 8) where code = new_code;
  insert into parties (code, host_id) values (new_code, auth.uid()) returning * into party;
  insert into party_members (party_id, user_id) values (party.id, auth.uid());
  return party;
end;
$$;

create function public.join_party(code text) returns public.parties
language plpgsql security definer set search_path = public as $$
declare
  party parties;
begin
  select * into party from parties p where p.code = upper(trim(join_party.code));
  if party.id is null then
    raise exception 'No party has that code';
  end if;
  if exists (select 1 from party_members where party_id = party.id and user_id = auth.uid()) then
    return party;
  end if;
  if party.status <> 'lobby' then
    raise exception 'That party has already started';
  end if;
  insert into party_members (party_id, user_id) values (party.id, auth.uid());
  return party;
end;
$$;

-- The first film that every member likes wins the party.
create function public.check_party_match() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.liked and
     (select count(*) from party_votes where party_id = new.party_id and imdb_id = new.imdb_id and liked)
     >= (select count(*) from party_members where party_id = new.party_id) then
    update parties set winner_imdb_id = new.imdb_id, status = 'done'
    where id = new.party_id and winner_imdb_id is null;
  end if;
  return new;
end;
$$;

create trigger party_votes_match after insert on public.party_votes
for each row execute function public.check_party_match();

-- ---------------------------------------------------------------------------
-- Row level security
-- ---------------------------------------------------------------------------

alter table public.profiles enable row level security;
alter table public.friendships enable row level security;
alter table public.log_entries enable row level security;
alter table public.parties enable row level security;
alter table public.party_members enable row level security;
alter table public.party_films enable row level security;
alter table public.party_votes enable row level security;

create policy "read own, friends and party mates" on public.profiles for select to authenticated
  using (id = auth.uid() or public.is_friend(id) or public.shares_party(id));
create policy "create own profile" on public.profiles for insert to authenticated
  with check (id = auth.uid());
create policy "update own profile" on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

create policy "read own friendships" on public.friendships for select to authenticated
  using (user_id = auth.uid());

create policy "manage own log" on public.log_entries for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "read friends' and party mates' logs" on public.log_entries for select to authenticated
  using (public.is_friend(user_id) or public.shares_party(user_id));

create policy "members read party" on public.parties for select to authenticated
  using (public.is_party_member(id));
create policy "host updates party" on public.parties for update to authenticated
  using (host_id = auth.uid()) with check (host_id = auth.uid());
create policy "host deletes party" on public.parties for delete to authenticated
  using (host_id = auth.uid());

create policy "members read members" on public.party_members for select to authenticated
  using (public.is_party_member(party_id));
create policy "host or self updates member" on public.party_members for update to authenticated
  using (public.is_party_host(party_id) or user_id = auth.uid());
create policy "host removes or self leaves" on public.party_members for delete to authenticated
  using (public.is_party_host(party_id) or user_id = auth.uid());

create policy "members read deck" on public.party_films for select to authenticated
  using (public.is_party_member(party_id));
create policy "host builds deck" on public.party_films for insert to authenticated
  with check (public.is_party_host(party_id));
create policy "host clears deck" on public.party_films for delete to authenticated
  using (public.is_party_host(party_id));

create policy "members read votes" on public.party_votes for select to authenticated
  using (public.is_party_member(party_id));
create policy "members vote while swiping" on public.party_votes for insert to authenticated
  with check (
    user_id = auth.uid()
    and public.is_party_member(party_id)
    and exists (select 1 from public.parties where id = party_id and status = 'swiping')
  );

-- ---------------------------------------------------------------------------
-- Grants (signed-in users, including guest accounts, use the "authenticated" role)
-- ---------------------------------------------------------------------------

revoke all on public.profiles, public.friendships, public.log_entries, public.parties,
  public.party_members, public.party_films, public.party_votes from anon;
grant select, insert, update on public.profiles to authenticated;
grant select on public.friendships to authenticated;
grant select, insert, update, delete on public.log_entries to authenticated;
grant select, update, delete on public.parties to authenticated;
grant select, update, delete on public.party_members to authenticated;
grant select, insert, delete on public.party_films to authenticated;
grant select, insert on public.party_votes to authenticated;

revoke execute on function public.add_friend(text), public.remove_friend(uuid), public.create_party(),
  public.join_party(text) from public, anon;
grant execute on function public.add_friend(text), public.remove_friend(uuid), public.create_party(),
  public.join_party(text) to authenticated;
