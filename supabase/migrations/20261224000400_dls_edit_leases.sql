begin;
create table if not exists dls_private.edit_leases (
    resource_key text primary key,
    user_id text not null,
    user_name text not null,
    session_hash text not null,
    token uuid not null,
    expires_at timestamptz not null
);
create index if not exists edit_leases_expiry_idx on dls_private.edit_leases (expires_at);
revoke all on dls_private.edit_leases from public, anon, authenticated;
commit;
