begin;
create table if not exists dls_private.sheet_sync_checkpoint (
    target_key text primary key,
    revision bigint not null default 0,
    updated_at timestamptz not null default now()
);
create table if not exists dls_private.sheet_sync_jobs (
    target_key text not null,
    collection text not null,
    entity_id text not null,
    revision bigint not null,
    payload jsonb,
    status text not null default 'pending' check(status in ('pending','succeeded')),
    attempts integer not null default 0,
    next_attempt_at timestamptz not null default now(),
    last_error text,
    last_destination jsonb,
    synced_at timestamptz,
    primary key(target_key,collection,entity_id)
);
create index if not exists sheet_sync_jobs_due on dls_private.sheet_sync_jobs(target_key,next_attempt_at,revision) where status='pending';
revoke all on dls_private.sheet_sync_checkpoint,dls_private.sheet_sync_jobs from public,anon,authenticated;
commit;
