# Data model — Neon Postgres 17

The game does not need the database to play. It needs it for history, profiles, leaderboards and moderation. Every write here happens **outside** the 20 Hz loop.

## 1. Schema (migrations/0001_init.sql)

```sql
create extension if not exists pgcrypto;

-- Identity -----------------------------------------------------------------
create table players (
  id             uuid primary key default gen_random_uuid(),
  display_name   text not null check (char_length(display_name) between 2 and 16),
  is_guest       boolean not null default true,
  is_minor      boolean not null default true,
  email_hash     text,                          -- never the plain email
  password_hash  text,                          -- null for guests
  totp_secret    text,                          -- encrypted at rest, 2FA opt-in
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  xmin_version   bigint not null default 1      -- our rowversion
);

create unique index players_name_unique on players (lower(display_name)) where is_guest = false;

create table player_sessions (
  id          uuid primary key default gen_random_uuid(),
  player_id   uuid not null references players(id) on delete cascade,
  token_hash  text not null,
  ip_hash     text,
  user_agent  text,
  created_at  timestamptz not null default now(),
  expires_at  timestamptz not null,
  revoked_at  timestamptz
);
create index player_sessions_lookup on player_sessions (token_hash) where revoked_at is null;
create index player_sessions_expiry on player_sessions (expires_at);

-- Social / safety ----------------------------------------------------------
create table blocks (
  player_id     uuid not null references players(id) on delete cascade,
  blocked_id    uuid not null references players(id) on delete cascade,
  created_at    timestamptz not null default now(),
  primary key (player_id, blocked_id),
  check (player_id <> blocked_id)
);

create table reports (
  id                 uuid primary key default gen_random_uuid(),
  reporter_id        uuid references players(id) on delete set null,
  reported_id        uuid not null references players(id) on delete cascade,
  match_id           uuid,
  reason             text not null check (reason in ('chat','cheating','griefing','name')),
  note               text check (char_length(note) <= 500),
  status             text not null default 'open' check (status in ('open','reviewed','actioned','dismissed')),
  handled_by         uuid references players(id),
  created_at         timestamptz not null default now(),
  decided_at         timestamptz
);
create index reports_open on reports (created_at) where status = 'open';
create index reports_reported on reports (reported_id, created_at desc);

create table audit_log (
  id          bigserial primary key,
  actor_id    uuid,
  action      text not null,
  subject     text,
  detail      jsonb not null default '{}'::jsonb,
  ip_hash     text,
  created_at  timestamptz not null default now()
);
create index audit_log_actor on audit_log (actor_id, created_at desc);
create index audit_log_time on audit_log (created_at desc);

-- Matches ------------------------------------------------------------------
create table matches (
  id               uuid primary key,             -- created by the room
  room_code        text not null,
  mode             text not null default 'classic' check (mode in ('classic','hide_n_seek')),
  map_version      text not null,
  winner           text not null check (winner in ('crew','impostor')),
  reason           text not null,
  duration_seconds integer not null check (duration_seconds between 30 and 3600),
  player_count     smallint not null check (player_count between 4 and 15),
  created_at       timestamptz not null default now()
) partition by range (created_at);

create table matches_2026_12 partition of matches
  for values from ('2026-12-01') to ('2027-01-01');

create index matches_recent on matches (created_at desc);
create index matches_code on matches (room_code);

create table match_players (
  match_id      uuid not null references matches(id) on delete cascade,
  player_id     uuid not null references players(id) on delete cascade,
  role          text not null check (role in ('crewmate','impostor')),
  tasks_done    smallint not null default 0,
  kills         smallint not null default 0,
  survived      boolean not null default false,
  correct_vote  boolean not null default false,
  primary key (match_id, player_id)
);
create index match_players_player on match_players (player_id, match_id);

-- Progression --------------------------------------------------------------
create table cosmetics (
  id          text primary key,                  -- 'hat.antenna'
  kind        text not null check (kind in ('hat','visor','suit','tag')),
  name        text not null,
  unlock_hint text not null default ''
);

create table player_cosmetics (
  player_id   uuid not null references players(id) on delete cascade,
  cosmetic_id text not null references cosmetics(id),
  equipped    boolean not null default false,
  unlocked_at timestamptz not null default now(),
  primary key (player_id, cosmetic_id)
);

-- Platform -----------------------------------------------------------------
create table feature_flags (
  key         text primary key,
  enabled     boolean not null default false,
  rollout     smallint not null default 0 check (rollout between 0 and 100),
  updated_at  timestamptz not null default now()
);

create table idempotency_keys (
  key          text primary key,
  route        text not null,
  request_hash text not null,
  status       smallint not null,
  response     jsonb not null,
  created_at   timestamptz not null default now()
);
create index idempotency_age on idempotency_keys (created_at);
```

## 2. Optimistic concurrency

Postgres `xmin` is the row version. We do not add a `version` column to every table; we compare `xmin`.

```sql
-- read
select id, display_name, xmin::text as version from players where id = $1;

-- write, only if unchanged
update players
   set display_name = $2, updated_at = now()
 where id = $1 and xmin::text = $3
returning xmin::text as version;
```

Zero rows updated → `409` with the current row in the body. The client may retry with the fresh version.

Tables that need this: `players`, `player_cosmetics`, `feature_flags`, `reports`.

`xmin` wraps at 4 billion transactions. On a free-tier game that takes years, and the consequence is a false conflict, not corruption. If it ever matters, add a `bigint version` column.

## 3. Read-optimized GETs

### 3.1 Materialized view for the leaderboard

```sql
create materialized view leaderboard_weekly as
select mp.player_id,
       p.display_name,
       count(*)                                      as games,
       count(*) filter (where m.winner = 'crew' and mp.role = 'crewmate') +
       count(*) filter (where m.winner = 'impostor' and mp.role = 'impostor') as wins,
       count(*) filter (where mp.correct_vote)       as correct_votes,
       (wins * 3 + count(*) filter (where mp.correct_vote)) as points,
       max(m.created_at)                             as last_played
  from match_players mp
  join matches m on m.id = mp.match_id
  join players p on p.id = mp.player_id
 where m.created_at >= now() - interval '7 days'
 group by mp.player_id, p.display_name;

create unique index leaderboard_weekly_pk on leaderboard_weekly (player_id);
create index leaderboard_weekly_points on leaderboard_weekly (points desc, player_id);
```

Refresh: every 5 minutes from the API background job (`refresh materialized view concurrently leaderboard_weekly`). Endpoint reads it with a keyset cursor on `(points desc, player_id)`.

### 3.2 Profile summary

```sql
create view player_summary as
select p.id, p.display_name, p.is_guest, p.created_at,
       count(mp.match_id)                            as games,
       count(*) filter (where (m.winner = 'crew' and mp.role = 'crewmate')
                          or (m.winner = 'impostor' and mp.role = 'impostor')) as wins,
       coalesce(sum(mp.kills), 0)                    as kills
  from players p
  left join match_players mp on mp.player_id = p.id
  left join matches m on m.id = mp.match_id
 group by p.id;
```

### 3.3 Endpoint → query map

| GET | Query | Cost |
| --- | --- | --- |
| `/leaderboard?period=weekly` | `select * from leaderboard_weekly order by points desc limit $1` | index only |
| `/me` | `select * from player_summary where id = $1` | one row |
| `/me/matches` | keyset on `(created_at desc, match_id)` joined to `match_players` | index scan |
| `/moderation/reports?status=open` | `reports_open` partial index | small |

## 4. Stored procedures

Only for multi-row invariants. Everything else is a parameterized query in the application layer.

```sql
-- Write a finished match atomically. Retried safely by match id.
create or replace function record_match(
  p_id uuid, p_room text, p_mode text, p_map text, p_winner text, p_reason text,
  p_duration integer, p_players jsonb
) returns void language plpgsql as $$
begin
  insert into matches (id, room_code, mode, map_version, winner, reason, duration_seconds, player_count)
  values (p_id, p_room, p_mode, p_map, p_winner, p_reason, p_duration, jsonb_array_length(p_players))
  on conflict (id) do nothing;

  if not found then
    return; -- already recorded, retry was harmless
  end if;

  insert into match_players (match_id, player_id, role, tasks_done, kills, survived, correct_vote)
  select p_id, (e->>'playerId')::uuid, e->>'role', (e->>'tasksDone')::int,
         (e->>'kills')::int, (e->>'survived')::boolean, (e->>'correctVote')::boolean
    from jsonb_array_elements(p_players) e;
end $$;
```

```sql
-- Delete old idempotency keys. One call per hour.
create or replace procedure prune_idempotency() language sql as $$
  delete from idempotency_keys where created_at < now() - interval '24 hours';
$$;
```

## 5. Indexes and why

| Index | Serves |
| --- | --- |
| `players_name_unique` | unique non-guest names, case-insensitive |
| `player_sessions_lookup` | token check on every socket handshake (hot path) |
| `reports_open` (partial) | moderation queue |
| `matches_recent` | history page, first page |
| `match_players_player` | a player's match list |
| `leaderboard_weekly_points` | leaderboard page |
| `idempotency_age` | pruning |

No index on `matches.room_code` beyond a plain btree: lookup by code is rare and small.

## 6. Neon free-tier notes

- 0.5 GB storage, 191 MB per branch. Matches are ~600 bytes each → over 100k matches fit in the free tier.
- Autosuspend after 5 minutes idle. Cold start is ~1 s. The API retries once.
- Connection limit is low: use one pooled `NpgsqlDataSource` per process, max 10 connections, and never connect from the room loop.
- Branch per PR: `neondb` is production, `pr-<number>` is created by a workflow for schema tests, deleted on merge.
- Backups: Neon keeps 6 hours of PITR on the free plan. Weekly `pg_dump` to a private GitHub release for a longer history.
- Migrations run as a separate job, never on app boot. `dotnet ef migrations` or plain SQL files in `services/EntreNos.Api/Infrastructure/Migrations`, tracked by a `schema_migrations` table.

## 7. Privacy rules for this schema

- `email_hash` is SHA-256 of the lowercased email plus a server pepper. The plain email is never stored.
- `ip_hash` is truncated to a /24 or /48 and hashed. It exists for abuse handling only, 30-day retention.
- Chat text is **not** stored in the database in v1. It goes to the moderation queue as a screenshot-free event with a hash if a report is filed, and it lives 30 days.
- Delete account: `delete from players where id=$1` cascades to sessions, cosmetics and match_players. Match rows stay, anonymised (player id nulled by `set null` where needed).
