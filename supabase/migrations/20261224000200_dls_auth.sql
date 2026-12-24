begin;
create table if not exists dls_private.users (
    id uuid primary key,
    username text not null check (username ~ '^[a-zA-Z0-9._-]{3,40}$'),
    name text not null,
    pharmacist text unique,
    role text not null check (role in ('admin','pharmacist','viewer')),
    hash text not null check (length(hash) = 161),
    enabled boolean not null default true,
    created_at timestamptz not null default now(),
    check (role <> 'pharmacist' or pharmacist is not null)
);
create unique index if not exists users_username_lower_idx on dls_private.users(lower(username));
create table if not exists dls_private.sessions (
    hash text primary key check (length(hash) = 64),
    user_id uuid not null references dls_private.users(id) on delete cascade,
    expires bigint not null
);
create index if not exists sessions_expires_idx on dls_private.sessions(expires);
create index if not exists sessions_user_idx on dls_private.sessions(user_id);
revoke all on dls_private.users, dls_private.sessions from public, anon, authenticated;
commit;
